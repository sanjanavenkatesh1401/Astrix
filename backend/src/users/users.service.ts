
import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

interface UserInput {
  tenantId: string;
  employeeId: string;
  name: string;
  email: string;
  departmentId?: string;
  locationId?: string;
  status?: string;
  roleIds?: string[];
}

@Injectable()
export class UsersService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll(tenantId: string) {
    return this.databaseService.withTenantContext(
      tenantId,
      async (client) => {
        const result = await client.query(
          `
          SELECT
            u.id, u.tenant_id, u.employee_id, u.name, u.email,
            u.department_id, d.name AS department_name,
            u.location_id, l.name AS location_name,
            u.status, u.created_at, u.updated_at,
            COALESCE(
              json_agg(json_build_object(
                'id', r.id,
                'role_name', r.role_name
              )) FILTER (WHERE r.id IS NOT NULL),
              '[]'
            ) AS roles
          FROM public.users u
          LEFT JOIN public.departments d
            ON d.id = u.department_id AND d.tenant_id = u.tenant_id
          LEFT JOIN public.locations l
            ON l.id = u.location_id AND l.tenant_id = u.tenant_id
          LEFT JOIN public.user_roles ur ON ur.user_id = u.id
          LEFT JOIN public.roles r
            ON r.id = ur.role_id AND r.tenant_id = u.tenant_id
          WHERE u.tenant_id = $1
          GROUP BY u.id, d.name, l.name
          ORDER BY u.name ASC
          `,
          [tenantId],
        );

        return result.rows;
      },
    );
  }

  async create(input: UserInput) {
    if (!input.employeeId || !input.name || !input.email) {
      throw new BadRequestException(
        'Employee ID, name and email are required',
      );
    }

    return this.databaseService.withTenantContext(
      input.tenantId,
      async (client) => {
        if (input.departmentId) {
          const department = await client.query(
            `SELECT id FROM public.departments
             WHERE id = $1 AND tenant_id = $2`,
            [input.departmentId, input.tenantId],
          );

          if (department.rowCount === 0) {
            throw new BadRequestException('Invalid department');
          }
        }

        if (input.locationId) {
          const location = await client.query(
            `SELECT id FROM public.locations
             WHERE id = $1 AND tenant_id = $2`,
            [input.locationId, input.tenantId],
          );

          if (location.rowCount === 0) {
            throw new BadRequestException('Invalid location');
          }
        }

        const roleIds = input.roleIds ?? [];

        if (roleIds.length > 0) {
          const roles = await client.query(
            `SELECT id FROM public.roles
             WHERE tenant_id = $1 AND id = ANY($2::uuid[])`,
            [input.tenantId, roleIds],
          );

          if (roles.rowCount !== new Set(roleIds).size) {
            throw new BadRequestException(
              'One or more roles are invalid for this tenant',
            );
          }
        }

        const userResult = await client.query(
          `
          INSERT INTO public.users (
            id, tenant_id, employee_id, name, email,
            department_id, location_id, status
          )
          VALUES (
            gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7
          )
          RETURNING *
          `,
          [
            input.tenantId,
            input.employeeId,
            input.name,
            input.email,
            input.departmentId ?? null,
            input.locationId ?? null,
            input.status ?? 'active',
          ],
        );

        const user = userResult.rows[0];

        for (const roleId of roleIds) {
          await client.query(
            `INSERT INTO public.user_roles (id, user_id, role_id)
             VALUES (gen_random_uuid(), $1, $2)`,
            [user.id, roleId],
          );
        }

        return {
          message: 'User created successfully',
          user,
        };
      },
    );
  }

  async update(userId: string, input: UserInput) {
    return this.databaseService.withTenantContext(
      input.tenantId,
      async (client) => {
        const existing = await client.query(
          `SELECT * FROM public.users
           WHERE id = $1 AND tenant_id = $2`,
          [userId, input.tenantId],
        );

        if (existing.rowCount === 0) {
          throw new NotFoundException('User not found');
        }

        const oldUser = existing.rows[0];

        const departmentId =
          input.departmentId === undefined
            ? oldUser.department_id
            : input.departmentId || null;

        const locationId =
          input.locationId === undefined
            ? oldUser.location_id
            : input.locationId || null;

        if (departmentId) {
          const check = await client.query(
            `SELECT id FROM public.departments
             WHERE id = $1 AND tenant_id = $2`,
            [departmentId, input.tenantId],
          );

          if (check.rowCount === 0) {
            throw new BadRequestException('Invalid department');
          }
        }

        if (locationId) {
          const check = await client.query(
            `SELECT id FROM public.locations
             WHERE id = $1 AND tenant_id = $2`,
            [locationId, input.tenantId],
          );

          if (check.rowCount === 0) {
            throw new BadRequestException('Invalid location');
          }
        }

        if (input.roleIds !== undefined) {
          const roleIds = input.roleIds;

          const roles = await client.query(
            `SELECT id FROM public.roles
             WHERE tenant_id = $1 AND id = ANY($2::uuid[])`,
            [input.tenantId, roleIds],
          );

          if (roles.rowCount !== new Set(roleIds).size) {
            throw new BadRequestException(
              'One or more roles are invalid for this tenant',
            );
          }

          await client.query(
            `DELETE FROM public.user_roles WHERE user_id = $1`,
            [userId],
          );

          for (const roleId of roleIds) {
            await client.query(
              `INSERT INTO public.user_roles (id, user_id, role_id)
               VALUES (gen_random_uuid(), $1, $2)`,
              [userId, roleId],
            );
          }
        }

        const updated = await client.query(
          `
          UPDATE public.users
          SET
            employee_id = $1,
            name = $2,
            email = $3,
            department_id = $4,
            location_id = $5,
            status = $6,
            updated_at = NOW()
          WHERE id = $7 AND tenant_id = $8
          RETURNING *
          `,
          [
            input.employeeId ?? oldUser.employee_id,
            input.name ?? oldUser.name,
            input.email ?? oldUser.email,
            departmentId,
            locationId,
            input.status ?? oldUser.status,
            userId,
            input.tenantId,
          ],
        );

        return {
          message: 'User updated successfully',
          user: updated.rows[0],
        };
      },
    );
  }
}
