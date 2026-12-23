import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import {
  dbErrorMessage,
  isUuid,
  nextCode,
  writeAudit,
} from '../common/db-helpers';

const ASSET_STATUSES = [
  'available',
  'assigned',
  'maintenance',
  'retired',
  'disposed',
  'lost',
];

@Injectable()
export class AssetsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll(tenantId: string, filters: any = {}) {
    const search = typeof filters.search === 'string' ? filters.search.trim() : '';
    const status = typeof filters.status === 'string' ? filters.status : '';
    const categoryId = isUuid(filters.categoryId) ? filters.categoryId : null;

    const result = await this.databaseService.getPool().query(
      `
      SELECT
        a.id, a.asset_code, a.asset_name, a.asset_tag,
        a.category_id, c.category_name,
        a.serial_number, a.model, a.description,
        a.purchase_date, a.purchase_cost, a.currency, a.status,
        a.created_at,
        aa.id AS active_assignment_id,
        aa.employee_id AS assigned_to_id,
        emp.name AS assigned_to_name,
        aa.department_id AS assigned_department_id,
        dept.name AS assigned_department_name,
        aa.allocation_date, aa.expected_return_date
      FROM public.assets a
      LEFT JOIN public.asset_categories c
        ON c.id = a.category_id AND c.tenant_id = a.tenant_id
      LEFT JOIN LATERAL (
        SELECT * FROM public.asset_assignments asg
        WHERE asg.asset_id = a.id
          AND asg.tenant_id = a.tenant_id
          AND asg.status = 'Active'
        ORDER BY asg.created_at DESC
        LIMIT 1
      ) aa ON TRUE
      LEFT JOIN public.users emp
        ON emp.id = aa.employee_id AND emp.tenant_id = a.tenant_id
      LEFT JOIN public.departments dept
        ON dept.id = aa.department_id AND dept.tenant_id = a.tenant_id
      WHERE a.tenant_id = $1
        AND ($2 = '' OR a.status = $2)
        AND ($3::uuid IS NULL OR a.category_id = $3::uuid)
        AND (
          $4 = ''
          OR a.asset_code ILIKE '%' || $4 || '%'
          OR a.asset_name ILIKE '%' || $4 || '%'
          OR COALESCE(a.serial_number, '') ILIKE '%' || $4 || '%'
          OR COALESCE(a.model, '') ILIKE '%' || $4 || '%'
        )
      ORDER BY a.created_at DESC, a.asset_code DESC
      `,
      [tenantId, status, categoryId, search],
    );

    return result.rows;
  }

  async findOne(tenantId: string, assetId: string) {
    const pool = this.databaseService.getPool();
    const result = await pool.query(
      `
      SELECT
        a.id, a.asset_code, a.asset_name, a.asset_tag,
        a.category_id, c.category_name,
        a.subcategory_id, a.serial_number, a.model, a.description,
        a.purchase_date, a.purchase_cost, a.currency, a.status,
        a.created_at,
        aa.id AS active_assignment_id,
        aa.employee_id AS assigned_to_id,
        emp.name AS assigned_to_name,
        emp.email AS assigned_to_email,
        aa.allocation_number,
        aa.department_id AS assigned_department_id,
        dept.name AS assigned_department_name,
        aa.allocation_date, aa.expected_return_date
      FROM public.assets a
      LEFT JOIN public.asset_categories c
        ON c.id = a.category_id AND c.tenant_id = a.tenant_id
      LEFT JOIN LATERAL (
        SELECT * FROM public.asset_assignments asg
        WHERE asg.asset_id = a.id
          AND asg.tenant_id = a.tenant_id
          AND asg.status = 'Active'
        ORDER BY asg.created_at DESC
        LIMIT 1
      ) aa ON TRUE
      LEFT JOIN public.users emp
        ON emp.id = aa.employee_id AND emp.tenant_id = a.tenant_id
      LEFT JOIN public.departments dept
        ON dept.id = aa.department_id AND dept.tenant_id = a.tenant_id
      WHERE a.id = $1 AND a.tenant_id = $2
      `,
      [assetId, tenantId],
    );

    if (result.rowCount === 0) {
      throw new NotFoundException('Asset not found');
    }

    const history = await pool.query(
      `
      SELECT
        asg.id, asg.allocation_number, asg.allocation_date,
        asg.expected_return_date, asg.status,
        asg.returned_date, asg.return_condition,
        emp.id AS employee_id, emp.name AS employee_name,
        dept.name AS department_name,
        asg.condition_at_allocation, asg.allocation_remarks
      FROM public.asset_assignments asg
      INNER JOIN public.users emp ON emp.id = asg.employee_id
      LEFT JOIN public.departments dept ON dept.id = asg.department_id
      WHERE asg.asset_id = $1 AND asg.tenant_id = $2
      ORDER BY asg.created_at DESC
      `,
      [assetId, tenantId],
    );

    const maintenance = await pool.query(
      `
      SELECT m.id, m.maintenance_type, m.issue_description, m.status,
             m.scheduled_date, m.completion_date, m.maintenance_cost,
             m.created_at
      FROM public.asset_maintenance m
      WHERE m.asset_id = $1 AND m.tenant_id = $2
      ORDER BY m.created_at DESC
      LIMIT 20
      `,
      [assetId, tenantId],
    );

    const warranties = await pool.query(
      `
      SELECT id, warranty_provider, warranty_start_date, warranty_end_date,
             warranty_terms, status
      FROM public.asset_warranties
      WHERE asset_id = $1 AND tenant_id = $2
      ORDER BY warranty_end_date DESC
      `,
      [assetId, tenantId],
    );

    return {
      ...result.rows[0],
      assignmentHistory: history.rows,
      maintenanceRecords: maintenance.rows,
      warranties: warranties.rows,
    };
  }

  async create(tenantId: string, input: any, actorId?: string) {
    if (!input.assetName?.trim()) {
      throw new BadRequestException('Asset name is required');
    }

    const status = input.status ?? 'available';
    if (!ASSET_STATUSES.includes(status)) {
      throw new BadRequestException('Invalid asset status');
    }

    return this.databaseService.withTenantContext(tenantId, async (client) => {
      if (input.categoryId) {
        const category = await client.query(
          `SELECT id FROM public.asset_categories WHERE id = $1 AND tenant_id = $2`,
          [input.categoryId, tenantId],
        );
        if (category.rowCount === 0) {
          throw new BadRequestException('Invalid asset category');
        }
      }

      const assetCode = await nextCode(client, tenantId, 'asset', {
        prefix: 'AST',
        width: 6,
      });

      let result;
      try {
        result = await client.query(
          `
          INSERT INTO public.assets (
            tenant_id, asset_code, asset_name, asset_tag,
            category_id, subcategory_id, serial_number, model,
            description, purchase_date, purchase_cost, currency, status
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
          RETURNING *
          `,
          [
            tenantId,
            assetCode,
            input.assetName.trim(),
            input.assetTag ?? null,
            input.categoryId ?? null,
            input.subcategoryId ?? null,
            input.serialNumber ?? null,
            input.model ?? null,
            input.description ?? null,
            input.purchaseDate || null,
            input.purchaseCost !== undefined && input.purchaseCost !== ''
              ? Number(input.purchaseCost)
              : null,
            input.currency ?? null,
            status,
          ],
        );
      } catch (error) {
        const message = dbErrorMessage(error);
        if (message) throw new BadRequestException(message);
        throw error;
      }

      const asset = result.rows[0];

      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'assets',
        action: 'create',
        recordId: asset.id,
        newValues: asset,
      });

      return {
        message: 'Asset registered successfully',
        asset,
        assetCode,
      };
    });
  }

  async update(tenantId: string, assetId: string, input: any, actorId?: string) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.assets WHERE id = $1 AND tenant_id = $2`,
        [assetId, tenantId],
      );

      if (existing.rowCount === 0) {
        throw new NotFoundException('Asset not found');
      }

      const oldAsset = existing.rows[0];

      if (input.assetName !== undefined && !input.assetName?.trim()) {
        throw new BadRequestException('Asset name cannot be empty');
      }

      if (input.status !== undefined && !ASSET_STATUSES.includes(input.status)) {
        throw new BadRequestException('Invalid asset status');
      }

      if (input.categoryId) {
        const category = await client.query(
          `SELECT id FROM public.asset_categories WHERE id = $1 AND tenant_id = $2`,
          [input.categoryId, tenantId],
        );
        if (category.rowCount === 0) {
          throw new BadRequestException('Invalid asset category');
        }
      }

      if (input.purchaseCost !== undefined && input.purchaseCost !== null && input.purchaseCost !== '') {
        if (Number.isNaN(Number(input.purchaseCost)) || Number(input.purchaseCost) < 0) {
          throw new BadRequestException('Purchase cost must be a non-negative number');
        }
      }

      let result;
      try {
        result = await client.query(
          `
          UPDATE public.assets
          SET asset_name = $1,
              asset_tag = $2,
              category_id = $3,
              serial_number = $4,
              model = $5,
              description = $6,
              purchase_date = $7,
              purchase_cost = $8,
              currency = $9,
              status = $10
          WHERE id = $11 AND tenant_id = $12
          RETURNING *
          `,
          [
            input.assetName?.trim() ?? oldAsset.asset_name,
            input.assetTag !== undefined ? input.assetTag : oldAsset.asset_tag,
            input.categoryId !== undefined ? input.categoryId || null : oldAsset.category_id,
            input.serialNumber !== undefined ? input.serialNumber : oldAsset.serial_number,
            input.model !== undefined ? input.model : oldAsset.model,
            input.description !== undefined ? input.description : oldAsset.description,
            input.purchaseDate !== undefined ? input.purchaseDate || null : oldAsset.purchase_date,
            input.purchaseCost !== undefined
              ? input.purchaseCost === '' || input.purchaseCost === null
                ? null
                : Number(input.purchaseCost)
              : oldAsset.purchase_cost,
            input.currency !== undefined ? input.currency : oldAsset.currency,
            input.status ?? oldAsset.status,
            assetId,
            tenantId,
          ],
        );
      } catch (error) {
        const message = dbErrorMessage(error);
        if (message) throw new BadRequestException(message);
        throw error;
      }

      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'assets',
        action: 'update',
        recordId: assetId,
        oldValues: oldAsset,
        newValues: result.rows[0],
      });

      return {
        message: 'Asset updated successfully',
        asset: result.rows[0],
      };
    });
  }

  async retire(tenantId: string, assetId: string, actorId?: string) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.assets WHERE id = $1 AND tenant_id = $2`,
        [assetId, tenantId],
      );

      if (existing.rowCount === 0) {
        throw new NotFoundException('Asset not found');
      }

      const active = await client.query(
        `SELECT id FROM public.asset_assignments
         WHERE asset_id = $1 AND tenant_id = $2 AND status = 'Active'`,
        [assetId, tenantId],
      );

      if ((active.rowCount ?? 0) > 0) {
        throw new BadRequestException(
          'Return or transfer the asset before retiring it',
        );
      }

      const result = await client.query(
        `UPDATE public.assets SET status = 'retired'
         WHERE id = $1 AND tenant_id = $2 RETURNING *`,
        [assetId, tenantId],
      );

      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'assets',
        action: 'retire',
        recordId: assetId,
        oldValues: existing.rows[0],
        newValues: result.rows[0],
      });

      return { message: 'Asset retired successfully', asset: result.rows[0] };
    });
  }
}
