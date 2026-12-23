import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import {
  dbErrorMessage,
  isUuid,
  nextCode,
  notify,
  writeAudit,
} from '../common/db-helpers';

@Injectable()
export class AssignmentsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll(user: any, filters: any = {}) {
    const canViewAll =
      user.permissions.includes('assignments.create') ||
      user.permissions.includes('assignments.transfer') ||
      user.permissions.includes('assignments.return');
    const status = typeof filters.status === 'string' ? filters.status : '';
    const assetId = isUuid(filters.assetId) ? filters.assetId : null;

    const result = await this.databaseService.getPool().query(
      `
      SELECT
        asg.id, asg.allocation_number, asg.allocation_date,
        asg.expected_return_date, asg.condition_at_allocation,
        asg.accessories_issued, asg.allocation_remarks,
        asg.status, asg.returned_date, asg.return_condition,
        asg.return_remarks, asg.created_at, asg.updated_at,
        asg.asset_id, a.asset_code, a.asset_name, a.status AS asset_status,
        asg.employee_id, emp.name AS employee_name, emp.email AS employee_email,
        asg.department_id, dept.name AS department_name
      FROM public.asset_assignments asg
      INNER JOIN public.assets a
        ON a.id = asg.asset_id AND a.tenant_id = asg.tenant_id
      INNER JOIN public.users emp
        ON emp.id = asg.employee_id AND emp.tenant_id = asg.tenant_id
      LEFT JOIN public.departments dept
        ON dept.id = asg.department_id AND dept.tenant_id = asg.tenant_id
      WHERE asg.tenant_id = $1
        AND ($2::uuid IS NULL OR asg.employee_id = $2::uuid)
        AND ($3 = '' OR asg.status = $3)
        AND ($4::uuid IS NULL OR asg.asset_id = $4::uuid)
      ORDER BY asg.created_at DESC
      `,
      [user.tenantId, canViewAll ? null : user.id, status, assetId],
    );

    return result.rows;
  }

  /**
   * View the asset behind an assignment. Employees can see only assets
   * assigned to them. Managers with assignment rights can view any assignment.
   */
  async getAssignmentAsset(user: any, assignmentId: string) {
    const canViewAll =
      user.permissions.includes('assignments.create') ||
      user.permissions.includes('assignments.transfer') ||
      user.permissions.includes('assignments.return');

    const result = await this.databaseService.getPool().query(
      `
      SELECT
        asg.id AS assignment_id, asg.allocation_number, asg.allocation_date,
        asg.expected_return_date, asg.condition_at_allocation,
        asg.accessories_issued, asg.allocation_remarks,
        asg.status AS assignment_status, asg.returned_date,
        asg.return_condition, asg.return_remarks, asg.employee_id,
        emp.name AS employee_name, emp.email AS employee_email,
        asg.department_id, dept.name AS department_name,
        a.id AS asset_id, a.asset_code, a.asset_name, a.description,
        a.serial_number, a.model, a.status AS asset_status,
        a.purchase_date, a.purchase_cost, a.currency,
        c.category_name
      FROM public.asset_assignments asg
      INNER JOIN public.assets a
        ON a.id = asg.asset_id AND a.tenant_id = asg.tenant_id
      INNER JOIN public.users emp
        ON emp.id = asg.employee_id AND emp.tenant_id = asg.tenant_id
      LEFT JOIN public.departments dept
        ON dept.id = asg.department_id AND dept.tenant_id = asg.tenant_id
      LEFT JOIN public.asset_categories c
        ON c.id = a.category_id AND c.tenant_id = a.tenant_id
      WHERE asg.id = $1 AND asg.tenant_id = $2
      `,
      [assignmentId, user.tenantId],
    );

    if (result.rowCount === 0) {
      throw new NotFoundException('Assignment not found');
    }

    const row = result.rows[0];

    if (!canViewAll && row.employee_id !== user.id) {
      throw new ForbiddenException(
        'You can view only assets assigned to you',
      );
    }

    return {
      assignment: {
        id: row.assignment_id,
        allocation_number: row.allocation_number,
        allocation_date: row.allocation_date,
        expected_return_date: row.expected_return_date,
        condition_at_allocation: row.condition_at_allocation,
        accessories_issued: row.accessories_issued,
        allocation_remarks: row.allocation_remarks,
        status: row.assignment_status,
        returned_date: row.returned_date,
        return_condition: row.return_condition,
        return_remarks: row.return_remarks,
        employee_id: row.employee_id,
        employee_name: row.employee_name,
        employee_email: row.employee_email,
        department_id: row.department_id,
        department_name: row.department_name,
      },
      asset: {
        id: row.asset_id,
        asset_code: row.asset_code,
        asset_name: row.asset_name,
        description: row.description,
        serial_number: row.serial_number,
        model: row.model,
        status: row.asset_status,
        purchase_date: row.purchase_date,
        purchase_cost: row.purchase_cost,
        currency: row.currency,
        category_name: row.category_name,
      },
    };
  }

  async assign(tenantId: string, input: any, actorId: string) {
    if (!isUuid(input.assetId) || !isUuid(input.employeeId)) {
      throw new BadRequestException('Asset ID and employee ID are required');
    }

    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const assetResult = await client.query(
        `SELECT * FROM public.assets WHERE id = $1 AND tenant_id = $2 FOR UPDATE`,
        [input.assetId, tenantId],
      );

      if (assetResult.rowCount === 0) {
        throw new NotFoundException('Asset not found');
      }

      const asset = assetResult.rows[0];

      if (asset.status === 'assigned') {
        throw new BadRequestException(
          'Asset is already assigned. Use transfer to move it to another employee.',
        );
      }

      if (!['available'].includes(asset.status)) {
        throw new BadRequestException(
          `Asset cannot be assigned while its status is ${asset.status}`,
        );
      }

      const employeeResult = await client.query(
        `SELECT id, name, email, department_id, status
         FROM public.users WHERE id = $1 AND tenant_id = $2`,
        [input.employeeId, tenantId],
      );

      if (employeeResult.rowCount === 0) {
        throw new BadRequestException('Invalid employee');
      }

      const employee = employeeResult.rows[0];

      if (employee.status !== 'active') {
        throw new BadRequestException('Cannot assign an asset to an inactive user');
      }

      const departmentId = input.departmentId || employee.department_id || null;
      if (departmentId) {
        const dept = await client.query(
          `SELECT id FROM public.departments WHERE id = $1 AND tenant_id = $2`,
          [departmentId, tenantId],
        );
        if (dept.rowCount === 0) {
          throw new BadRequestException('Invalid department');
        }
      }

      if (input.expectedReturnDate && input.expectedReturnDate < new Date().toISOString().slice(0, 10)) {
        throw new BadRequestException('Expected return date cannot be in the past');
      }

      const allocationNumber = await nextCode(client, tenantId, 'allocation', {
        prefix: 'ASN',
        width: 6,
      });

      let assignment;
      try {
        const inserted = await client.query(
          `
          INSERT INTO public.asset_assignments (
            tenant_id, asset_id, employee_id, department_id,
            allocation_number, allocation_date, expected_return_date,
            condition_at_allocation, accessories_issued, allocation_remarks,
            approved_by, status
          )
          VALUES ($1, $2, $3, $4, $5, CURRENT_DATE, $6, $7, $8, $9, $10, 'Active')
          RETURNING *
          `,
          [
            tenantId,
            input.assetId,
            input.employeeId,
            departmentId,
            allocationNumber,
            input.expectedReturnDate || null,
            input.conditionAtAllocation ?? null,
            input.accessoriesIssued ?? null,
            input.allocationRemarks ?? null,
            actorId,
          ],
        );
        assignment = inserted.rows[0];
      } catch (error) {
        const message = dbErrorMessage(error);
        if (message) throw new BadRequestException(message);
        throw error;
      }

      await client.query(
        `UPDATE public.assets SET status = 'assigned' WHERE id = $1 AND tenant_id = $2`,
        [input.assetId, tenantId],
      );

      await notify(client, {
        tenantId,
        userId: input.employeeId,
        type: 'asset_assigned',
        message: `Asset ${asset.asset_code} (${asset.asset_name}) has been assigned to you. Allocation ${allocationNumber}.`,
      });

      await writeAudit(client, {
        tenantId,
        userId: actorId,
        module: 'assignments',
        action: 'assign',
        recordId: assignment.id,
        newValues: { ...assignment, assetCode: asset.asset_code },
      });

      return {
        message: 'Asset assigned successfully',
        assignment,
        allocationNumber,
      };
    });
  }

  async returnAsset(
    tenantId: string,
    assignmentId: string,
    input: any,
    actorId: string,
  ) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.asset_assignments
         WHERE id = $1 AND tenant_id = $2 FOR UPDATE`,
        [assignmentId, tenantId],
      );

      if (existing.rowCount === 0) {
        throw new NotFoundException('Assignment not found');
      }

      const assignment = existing.rows[0];

      if (assignment.status !== 'Active') {
        throw new BadRequestException('Only active assignments can be returned');
      }

      const updated = await client.query(
        `
        UPDATE public.asset_assignments
        SET status = 'Returned',
            returned_date = CURRENT_DATE,
            return_condition = $1,
            return_remarks = $2,
            updated_at = NOW()
        WHERE id = $3 AND tenant_id = $4
        RETURNING *
        `,
        [
          input.condition ?? input.returnCondition ?? null,
          input.remarks ?? input.returnRemarks ?? null,
          assignmentId,
          tenantId,
        ],
      );

      const assetResult = await client.query(
        `UPDATE public.assets SET status = 'available'
         WHERE id = $1 AND tenant_id = $2
         RETURNING id, asset_code, asset_name`,
        [assignment.asset_id, tenantId],
      );

      const asset = assetResult.rows[0];

      await notify(client, {
        tenantId,
        userId: assignment.employee_id,
        type: 'asset_returned',
        message: `Asset ${asset?.asset_code ?? ''} has been returned and is now available.`,
      });

      await writeAudit(client, {
        tenantId,
        userId: actorId,
        module: 'assignments',
        action: 'return',
        recordId: assignmentId,
        oldValues: assignment,
        newValues: updated.rows[0],
      });

      return {
        message: 'Asset returned successfully',
        assignment: updated.rows[0],
      };
    });
  }

  async transfer(
    tenantId: string,
    assignmentId: string,
    input: any,
    actorId: string,
  ) {
    if (!isUuid(input.toEmployeeId)) {
      throw new BadRequestException('Destination employee is required');
    }

    if (!input.reason?.trim()) {
      throw new BadRequestException('Transfer reason is required');
    }

    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.asset_assignments
         WHERE id = $1 AND tenant_id = $2 FOR UPDATE`,
        [assignmentId, tenantId],
      );

      if (existing.rowCount === 0) {
        throw new NotFoundException('Assignment not found');
      }

      const current = existing.rows[0];

      if (current.status !== 'Active') {
        throw new BadRequestException('Only active assignments can be transferred');
      }

      if (current.employee_id === input.toEmployeeId) {
        throw new BadRequestException('Asset is already assigned to this employee');
      }

      const destination = await client.query(
        `SELECT id, name, email, department_id, status
         FROM public.users WHERE id = $1 AND tenant_id = $2`,
        [input.toEmployeeId, tenantId],
      );

      if (destination.rowCount === 0) {
        throw new BadRequestException('Invalid destination employee');
      }

      const destUser = destination.rows[0];
      if (destUser.status !== 'active') {
        throw new BadRequestException('Cannot transfer to an inactive user');
      }

      const destinationDepartmentId =
        input.toDepartmentId || destUser.department_id || null;

      if (destinationDepartmentId) {
        const dept = await client.query(
          `SELECT id FROM public.departments WHERE id = $1 AND tenant_id = $2`,
          [destinationDepartmentId, tenantId],
        );
        if (dept.rowCount === 0) {
          throw new BadRequestException('Invalid destination department');
        }
      }

      if (input.toLocationId) {
        const loc = await client.query(
          `SELECT id FROM public.locations WHERE id = $1 AND tenant_id = $2`,
          [input.toLocationId, tenantId],
        );
        if (loc.rowCount === 0) {
          throw new BadRequestException('Invalid destination location');
        }
      }

      const assetResult = await client.query(
        `SELECT id, asset_code, asset_name FROM public.assets
         WHERE id = $1 AND tenant_id = $2`,
        [current.asset_id, tenantId],
      );
      const asset = assetResult.rows[0];

      await client.query(
        `UPDATE public.asset_assignments
         SET status = 'Transferred',
             returned_date = CURRENT_DATE,
             return_remarks = $1,
             updated_at = NOW()
         WHERE id = $2 AND tenant_id = $3`,
        [input.reason.trim(), assignmentId, tenantId],
      );

      const allocationNumber = await nextCode(client, tenantId, 'allocation', {
        prefix: 'ASN',
        width: 6,
      });

      const inserted = await client.query(
        `
        INSERT INTO public.asset_assignments (
          tenant_id, asset_id, employee_id, department_id,
          allocation_number, allocation_date, expected_return_date,
          condition_at_allocation, accessories_issued, allocation_remarks,
          approved_by, status, transferred_from_assignment_id
        )
        VALUES ($1, $2, $3, $4, $5, CURRENT_DATE, $6, $7, $8, $9, $10, 'Active', $11)
        RETURNING *
        `,
        [
          tenantId,
          current.asset_id,
          input.toEmployeeId,
          destinationDepartmentId,
          allocationNumber,
          input.expectedReturnDate || current.expected_return_date || null,
          input.conditionAtAllocation ?? current.condition_at_allocation ?? null,
          input.accessoriesIssued ?? current.accessories_issued ?? null,
          input.reason.trim(),
          actorId,
          assignmentId,
        ],
      );

      const movementNumber = await nextCode(client, tenantId, 'movement', {
        prefix: 'MOV',
        width: 6,
      });

      await client.query(
        `
        INSERT INTO public.asset_movements (
          tenant_id, asset_id, movement_request_number,
          current_employee_id, destination_employee_id,
          destination_location_id, movement_type, movement_reason,
          requested_date, status, actual_movement_date, confirmed_by,
          confirmation_details
        )
        VALUES ($1, $2, $3, $4, $5, $6, 'Permanent', $7, CURRENT_DATE,
                'Completed', NOW(), $8, $9)
        `,
        [
          tenantId,
          current.asset_id,
          movementNumber,
          current.employee_id,
          input.toEmployeeId,
          input.toLocationId ?? null,
          input.reason.trim(),
          actorId,
          `Transferred from assignment ${current.allocation_number} to ${allocationNumber}`,
        ],
      );

      await notify(client, {
        tenantId,
        userId: current.employee_id,
        type: 'asset_transferred',
        message: `Asset ${asset?.asset_code ?? ''} (${asset?.asset_name ?? ''}) was transferred from you to ${destUser.name}.`,
      });

      await notify(client, {
        tenantId,
        userId: input.toEmployeeId,
        type: 'asset_transferred',
        message: `Asset ${asset?.asset_code ?? ''} (${asset?.asset_name ?? ''}) has been transferred to you. Allocation ${allocationNumber}.`,
      });

      await writeAudit(client, {
        tenantId,
        userId: actorId,
        module: 'assignments',
        action: 'transfer',
        recordId: inserted.rows[0].id,
        oldValues: current,
        newValues: {
          ...inserted.rows[0],
          movementNumber,
          reason: input.reason.trim(),
        },
      });

      return {
        message: 'Asset transferred successfully',
        assignment: inserted.rows[0],
        allocationNumber,
        movementNumber,
      };
    });
  }
}
