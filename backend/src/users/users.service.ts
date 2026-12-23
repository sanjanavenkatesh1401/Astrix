import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { dbErrorMessage, notify, writeAudit } from '../common/db-helpers';
import * as bcrypt from 'bcryptjs';

interface UserInput {
  tenantId: string;
  employeeId: string;
  name: string;
  email: string;
  password?: string;
  departmentId?: string;
  locationId?: string;
  status?: string;
  designation?: string;
  roleIds?: string[];
}

const VALID_STATUSES = ['active', 'inactive', 'suspended'];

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
            u.designation,
            u.status, u.last_login_at, u.created_at, u.updated_at,
            COALESCE(
              json_agg(DISTINCT jsonb_build_object(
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

  async findOne(tenantId: string, userId: string) {
    return this.databaseService.withTenantContext(tenantId, async (client) =>
      this.loadUser(client, tenantId, userId),
    );
  }

  private async loadUser(client: any, tenantId: string, userId: string) {
    const result = await client.query(
      `
      SELECT
        u.id, u.tenant_id, u.employee_id, u.name, u.email,
        u.department_id, d.name AS department_name,
        u.location_id, l.name AS location_name,
        u.designation,
        u.status, u.last_login_at, u.created_at, u.updated_at,
        COALESCE((
          SELECT json_agg(json_build_object('id', r.id, 'role_name', r.role_name))
          FROM public.user_roles ur
          INNER JOIN public.roles r ON r.id = ur.role_id AND r.tenant_id = u.tenant_id
          WHERE ur.user_id = u.id
        ), '[]'::json) AS roles
      FROM public.users u
      LEFT JOIN public.departments d
        ON d.id = u.department_id AND d.tenant_id = u.tenant_id
      LEFT JOIN public.locations l
        ON l.id = u.location_id AND l.tenant_id = u.tenant_id
      WHERE u.id = $1 AND u.tenant_id = $2
      `,
      [userId, tenantId],
    );

    if (result.rowCount === 0) {
      throw new NotFoundException('User not found');
    }

    return result.rows[0];
  }

  async create(input: UserInput, actorId?: string) {
    if (!input.employeeId || !input.name || !input.email) {
      throw new BadRequestException(
        'Employee ID, name and email are required',
      );
    }

    if (!/^\S+@\S+\.\S+$/.test(input.email)) {
      throw new BadRequestException('A valid email address is required');
    }

    if (!input.password || input.password.length < 6) {
      throw new BadRequestException(
        'Password is required and must be at least 6 characters',
      );
    }

    const status = input.status ?? 'active';
    if (!VALID_STATUSES.includes(status)) {
      throw new BadRequestException('Invalid user status');
    }

    const rawPassword: string = input.password;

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

        const passwordHash = await bcrypt.hash(rawPassword, 10);

        let userResult;
        try {
          userResult = await client.query(
            `
            INSERT INTO public.users (
              tenant_id, employee_id, name, email,
              department_id, location_id, status, password_hash, designation
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING id, tenant_id, employee_id, name, email,
                      department_id, location_id, status, designation,
                      created_at, updated_at
            `,
            [
              input.tenantId,
              input.employeeId,
              input.name.trim(),
              input.email.trim().toLowerCase(),
              input.departmentId ?? null,
              input.locationId ?? null,
              status,
              passwordHash,
              input.designation?.trim() || null,
            ],
          );
        } catch (error) {
          const message = dbErrorMessage(error);
          if (message) throw new BadRequestException(message);
          throw error;
        }

        const user = userResult.rows[0];

        for (const roleId of new Set(roleIds)) {
          await client.query(
            `INSERT INTO public.user_roles (user_id, role_id)
             VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [user.id, roleId],
          );
        }

        await writeAudit(client, {
          tenantId: input.tenantId,
          userId: actorId ?? null,
          module: 'users',
          action: 'create',
          recordId: user.id,
          newValues: { name: user.name, email: user.email, status: user.status, roleIds },
        });

        return {
          message: 'User created successfully',
          user: await this.loadUser(client, input.tenantId, user.id),
        };
      },
    );
  }

  async update(userId: string, input: UserInput, actorId?: string) {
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

        const nextStatus = input.status ?? oldUser.status;
        if (!VALID_STATUSES.includes(nextStatus)) {
          throw new BadRequestException('Invalid user status');
        }

        if (actorId && actorId === userId && nextStatus !== 'active') {
          throw new BadRequestException('You cannot deactivate your own account');
        }

        if (input.email !== undefined && !/^\S+@\S+\.\S+$/.test(input.email)) {
          throw new BadRequestException('A valid email address is required');
        }

        const newPassword =
          typeof input.password === 'string' ? input.password : undefined;
        if (newPassword !== undefined && newPassword !== '') {
          if (newPassword.length < 6) {
            throw new BadRequestException('Password must be at least 6 characters');
          }
        }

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

          for (const roleId of new Set(roleIds)) {
            await client.query(
              `INSERT INTO public.user_roles (user_id, role_id)
               VALUES ($1, $2) ON CONFLICT DO NOTHING`,
              [userId, roleId],
            );
          }

          // Keep at least one active Organization Admin in the organization.
          const admins = await client.query(
            `
            SELECT COUNT(*)::int AS count
            FROM public.users u
            INNER JOIN public.user_roles ur ON ur.user_id = u.id
            INNER JOIN public.roles r
              ON r.id = ur.role_id AND r.tenant_id = u.tenant_id
            WHERE u.tenant_id = $1
              AND u.status = 'active'
              AND r.role_name = 'Organization Admin'
            `,
            [input.tenantId],
          );
          if (Number(admins.rows[0]?.count ?? 0) === 0) {
            throw new BadRequestException(
              'At least one active Organization Admin is required',
            );
          }
        }

        let passwordHash = oldUser.password_hash;
        if (newPassword !== undefined && newPassword.length > 0) {
          passwordHash = await bcrypt.hash(newPassword, 10);
        }

        const designation =
          input.designation === undefined
            ? oldUser.designation
            : input.designation?.trim() || null;

        let updated;
        try {
          updated = await client.query(
            `
            UPDATE public.users
            SET
              employee_id = $1,
              name = $2,
              email = $3,
              department_id = $4,
              location_id = $5,
              status = $6,
              password_hash = $7,
              designation = $8,
              updated_at = NOW()
            WHERE id = $9 AND tenant_id = $10
            RETURNING id, tenant_id, employee_id, name, email,
                      department_id, location_id, status, designation,
                      created_at, updated_at
            `,
            [
              input.employeeId ?? oldUser.employee_id,
              input.name ?? oldUser.name,
              input.email !== undefined
                ? input.email.trim().toLowerCase()
                : oldUser.email,
              departmentId,
              locationId,
              nextStatus,
              passwordHash,
              designation,
              userId,
              input.tenantId,
            ],
          );
        } catch (error) {
          const message = dbErrorMessage(error);
          if (message) throw new BadRequestException(message);
          throw error;
        }

        if (nextStatus !== oldUser.status) {
          await notify(client, {
            tenantId: input.tenantId,
            userId,
            type: 'account',
            message:
              nextStatus === 'active'
                ? 'Your account has been reactivated.'
                : `Your account status changed to ${nextStatus}.`,
          });
        }

        await writeAudit(client, {
          tenantId: input.tenantId,
          userId: actorId ?? null,
          module: 'users',
          action: nextStatus !== oldUser.status && nextStatus !== 'active' ? 'deactivate' : 'update',
          recordId: userId,
          oldValues: {
            employeeId: oldUser.employee_id,
            name: oldUser.name,
            email: oldUser.email,
            status: oldUser.status,
            departmentId: oldUser.department_id,
            locationId: oldUser.location_id,
          },
          newValues: {
            employeeId: updated.rows[0].employee_id,
            name: updated.rows[0].name,
            email: updated.rows[0].email,
            status: updated.rows[0].status,
            departmentId: updated.rows[0].department_id,
            locationId: updated.rows[0].location_id,
            roleIds: input.roleIds,
          },
        });

        return {
          message: 'User updated successfully',
          user: await this.loadUser(client, input.tenantId, userId),
        };
      },
    );
  }

  async resetPassword(
    tenantId: string,
    userId: string,
    password: string | undefined,
    actorId?: string,
  ) {
    if (!password || password.length < 6) {
      throw new BadRequestException(
        'Password is required and must be at least 6 characters',
      );
    }

    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const hash = await bcrypt.hash(password, 10);
      const result = await client.query(
        `UPDATE public.users
         SET password_hash = $1, failed_login_attempts = 0, locked_until = NULL, updated_at = NOW()
         WHERE id = $2 AND tenant_id = $3
         RETURNING id`,
        [hash, userId, tenantId],
      );

      if (result.rowCount === 0) {
        throw new NotFoundException('User not found');
      }

      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'users',
        action: 'reset_password',
        recordId: userId,
      });

      return { message: 'Password reset successfully' };
    });
  }
}
