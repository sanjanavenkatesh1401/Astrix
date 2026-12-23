import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { isUuid, notify, writeAudit } from '../common/db-helpers';

const MAINTENANCE_TYPES = ['Preventive', 'Corrective'];
const MAINTENANCE_STATUSES = ['Open', 'In Progress', 'Completed'];

@Injectable()
export class MaintenanceService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll(user: any, filters: any = {}) {
    const canViewAll = user.permissions.includes('maintenance.update');
    const status = typeof filters.status === 'string' ? filters.status : '';
    const assetId = isUuid(filters.assetId) ? filters.assetId : null;

    const result = await this.databaseService.getPool().query(
      `
      SELECT
        m.id, m.asset_id, a.asset_code, a.asset_name,
        m.maintenance_type, m.issue_description, m.request_date,
        m.assigned_technician, tech.name AS technician_name,
        m.vendor_id, m.scheduled_date, m.completion_date,
        m.maintenance_cost, m.status, m.service_report,
        m.created_at, m.updated_at,
        emp.name AS current_assignee_name
      FROM public.asset_maintenance m
      INNER JOIN public.assets a
        ON a.id = m.asset_id AND a.tenant_id = m.tenant_id
      LEFT JOIN public.users tech
        ON tech.id = m.assigned_technician AND tech.tenant_id = m.tenant_id
      LEFT JOIN LATERAL (
        SELECT asg.employee_id FROM public.asset_assignments asg
        WHERE asg.asset_id = a.id AND asg.tenant_id = a.tenant_id AND asg.status = 'Active'
        ORDER BY asg.created_at DESC LIMIT 1
      ) active ON TRUE
      LEFT JOIN public.users emp ON emp.id = active.employee_id
      WHERE m.tenant_id = $1
        AND ($2::uuid IS NULL OR m.requested_by = $2::uuid OR active.employee_id = $2::uuid)
        AND ($3 = '' OR m.status = $3)
        AND ($4::uuid IS NULL OR m.asset_id = $4::uuid)
      ORDER BY m.created_at DESC
      `,
      [user.tenantId, canViewAll ? null : user.id, status, assetId],
    );

    return result.rows;
  }

  async create(user: any, input: any) {
    if (!isUuid(input.assetId)) {
      throw new BadRequestException('Asset is required');
    }

    if (!MAINTENANCE_TYPES.includes(input.maintenanceType)) {
      throw new BadRequestException('Maintenance type must be Preventive or Corrective');
    }

    if (!input.issueDescription?.trim()) {
      throw new BadRequestException('Issue description is required');
    }

    const tenantId = user.tenantId;

    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const assetResult = await client.query(
        `SELECT * FROM public.assets WHERE id = $1 AND tenant_id = $2 FOR UPDATE`,
        [input.assetId, tenantId],
      );

      if (assetResult.rowCount === 0) {
        throw new NotFoundException('Asset not found');
      }

      const asset = assetResult.rows[0];

      // Employees can raise maintenance requests only for assets assigned to them.
      if (!user.permissions.includes('maintenance.update')) {
        const own = await client.query(
          `SELECT 1 FROM public.asset_assignments
           WHERE tenant_id = $1 AND asset_id = $2 AND employee_id = $3
             AND status = 'Active'
           LIMIT 1`,
          [tenantId, asset.id, user.id],
        );
        if ((own.rowCount ?? 0) === 0) {
          throw new ForbiddenException(
            'You can raise maintenance requests only for assets assigned to you',
          );
        }
      }

      if (input.assignedTechnician) {
        const tech = await client.query(
          `SELECT id FROM public.users WHERE id = $1 AND tenant_id = $2`,
          [input.assignedTechnician, tenantId],
        );
        if (tech.rowCount === 0) {
          throw new BadRequestException('Invalid assigned technician');
        }
      }

      let cost: number | null = null;
      if (input.maintenanceCost !== undefined && input.maintenanceCost !== '' && input.maintenanceCost !== null) {
        cost = Number(input.maintenanceCost);
        if (Number.isNaN(cost) || cost < 0) {
          throw new BadRequestException('Maintenance cost must be a non-negative number');
        }
      }

      const inserted = await client.query(
        `
        INSERT INTO public.asset_maintenance (
          tenant_id, asset_id, maintenance_type, issue_description,
          request_date, assigned_technician, vendor_id, scheduled_date,
          maintenance_cost, status, requested_by
        )
        VALUES ($1, $2, $3, $4, COALESCE($5::date, CURRENT_DATE), $6, $7, $8, $9, 'Open', $10)
        RETURNING *
        `,
        [
          tenantId,
          input.assetId,
          input.maintenanceType,
          input.issueDescription.trim(),
          input.requestDate || null,
          input.assignedTechnician || null,
          input.vendorId || null,
          input.scheduledDate || null,
          cost ?? 0,
          user.id,
        ],
      );

      const record = inserted.rows[0];

      if (asset.status === 'available') {
        await client.query(
          `UPDATE public.assets SET status = 'maintenance' WHERE id = $1 AND tenant_id = $2`,
          [asset.id, tenantId],
        );
      }

      const active = await client.query(
        `SELECT employee_id FROM public.asset_assignments
         WHERE asset_id = $1 AND tenant_id = $2 AND status = 'Active' LIMIT 1`,
        [asset.id, tenantId],
      );

      if ((active.rowCount ?? 0) > 0) {
        await notify(client, {
          tenantId,
          userId: active.rows[0].employee_id,
          type: 'maintenance',
          message: `Maintenance request opened for ${asset.asset_code} (${asset.asset_name}): ${input.maintenanceType}.`,
        });
      }

      if (input.assignedTechnician) {
        await notify(client, {
          tenantId,
          userId: input.assignedTechnician,
          type: 'maintenance_assigned',
          message: `You were assigned maintenance for ${asset.asset_code} (${asset.asset_name}).`,
        });
      }

      await writeAudit(client, {
        tenantId,
        userId: user.id,
        module: 'maintenance',
        action: 'create',
        recordId: record.id,
        newValues: record,
      });

      return { message: 'Maintenance request created successfully', maintenance: record };
    });
  }

  async update(tenantId: string, id: string, input: any, actorId: string) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.asset_maintenance WHERE id = $1 AND tenant_id = $2 FOR UPDATE`,
        [id, tenantId],
      );

      if (existing.rowCount === 0) {
        throw new NotFoundException('Maintenance record not found');
      }

      const record = existing.rows[0];

      if (input.status !== undefined && !MAINTENANCE_STATUSES.includes(input.status)) {
        throw new BadRequestException('Invalid maintenance status');
      }

      if (input.maintenanceType !== undefined && !MAINTENANCE_TYPES.includes(input.maintenanceType)) {
        throw new BadRequestException('Invalid maintenance type');
      }

      if (input.assignedTechnician) {
        const tech = await client.query(
          `SELECT id FROM public.users WHERE id = $1 AND tenant_id = $2`,
          [input.assignedTechnician, tenantId],
        );
        if (tech.rowCount === 0) {
          throw new BadRequestException('Invalid assigned technician');
        }
      }

      let cost = record.maintenance_cost;
      if (input.maintenanceCost !== undefined && input.maintenanceCost !== '' && input.maintenanceCost !== null) {
        const parsed = Number(input.maintenanceCost);
        if (Number.isNaN(parsed) || parsed < 0) {
          throw new BadRequestException('Maintenance cost must be a non-negative number');
        }
        cost = parsed;
      }

      const nextStatus = input.status ?? record.status;
      let completionDate = input.completionDate !== undefined ? input.completionDate : record.completion_date;
      if (nextStatus === 'Completed' && !completionDate) {
        completionDate = new Date().toISOString().slice(0, 10);
      }
      if (nextStatus !== 'Completed' && nextStatus !== record.status) {
        completionDate = null;
      }

      const updated = await client.query(
        `
        UPDATE public.asset_maintenance
        SET maintenance_type = $1,
            issue_description = $2,
            assigned_technician = $3,
            scheduled_date = $4,
            completion_date = $5,
            maintenance_cost = $6,
            status = $7,
            service_report = $8,
            updated_at = NOW()
        WHERE id = $9 AND tenant_id = $10
        RETURNING *
        `,
        [
          input.maintenanceType ?? record.maintenance_type,
          input.issueDescription?.trim() ?? record.issue_description,
          input.assignedTechnician !== undefined
            ? input.assignedTechnician || null
            : record.assigned_technician,
          input.scheduledDate !== undefined ? input.scheduledDate || null : record.scheduled_date,
          completionDate,
          cost,
          nextStatus,
          input.serviceReport !== undefined ? input.serviceReport : record.service_report,
          id,
          tenantId,
        ],
      );

      if (nextStatus === 'Completed' && record.status !== 'Completed') {
        const asset = await client.query(
          `SELECT * FROM public.assets WHERE id = $1 AND tenant_id = $2`,
          [record.asset_id, tenantId],
        );
        if ((asset.rowCount ?? 0) > 0 && asset.rows[0].status === 'maintenance') {
          await client.query(
            `UPDATE public.assets SET status = 'available' WHERE id = $1 AND tenant_id = $2`,
            [asset.rows[0].id, tenantId],
          );
        }

        const active = await client.query(
          `SELECT employee_id FROM public.asset_assignments
           WHERE asset_id = $1 AND tenant_id = $2 AND status = 'Active' LIMIT 1`,
          [record.asset_id, tenantId],
        );
        if ((active.rowCount ?? 0) > 0) {
          await notify(client, {
            tenantId,
            userId: active.rows[0].employee_id,
            type: 'maintenance',
            message: `Maintenance completed for asset ${asset.rows[0]?.asset_code ?? ''}.`,
          });
        }
      }

      await writeAudit(client, {
        tenantId,
        userId: actorId,
        module: 'maintenance',
        action: 'update',
        recordId: id,
        oldValues: record,
        newValues: updated.rows[0],
      });

      return { message: 'Maintenance record updated successfully', maintenance: updated.rows[0] };
    });
  }
}
