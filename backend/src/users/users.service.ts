import {
  Injectable,
  BadRequestException,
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
import * as bcrypt from 'bcryptjs';

interface UserInput {
  tenantId: string;
  employeeId?: string;
  name: string;
  email: string;
  password?: string;
  confirmPassword?: string;
  departmentId?: string;
  locationId?: string;
  status?: string;
  designation?: string;
  roleIds?: string[];
  phone?: string;
  dateOfBirth?: string;
  profilePhoto?: string;
  gender?: string;
  employeeType?: string;
  employmentStatus?: string;
  joiningDate?: string;
  reportingManagerId?: string;
  username?: string;
  mustChangePassword?: boolean;
  accountExpiryDate?: string;
}

const VALID_STATUSES = ['active', 'inactive', 'suspended', 'locked'];
const ADMIN_ROLE_NAMES = ['Admin / Asset Manager', 'Organization Admin'];

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function clean(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function cleanDate(value: unknown, label: string): string | null {
  const text = clean(value);
  if (!text) return null;
  if (!DATE_PATTERN.test(text) || Number.isNaN(new Date(text).getTime())) {
    throw new BadRequestException(`${label} must be a valid date`);
  }
  return text;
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
            u.phone, u.date_of_birth, u.profile_photo, u.gender,
            u.employee_type, u.employment_status, u.joining_date,
            u.username, u.must_change_password, u.account_expiry_date,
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
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const user = await this.loadUser(client, tenantId, userId);
      const assetInfo = await this.loadAssetInfo(client, tenantId, userId);
      return { ...user, ...assetInfo };
    });
  }

  private async loadUser(client: any, tenantId: string, userId: string) {
    const result = await client.query(
      `
      SELECT
        u.id, u.tenant_id, u.employee_id, u.name, u.email,
        u.phone, u.date_of_birth, u.profile_photo, u.gender,
        u.employee_type, u.employment_status, u.joining_date,
        u.reporting_manager_id, mgr.name AS reporting_manager_name,
        u.username, u.must_change_password, u.account_expiry_date,
        u.department_id, d.name AS department_name,
        u.location_id, l.name AS location_name,
        u.designation,
        u.status, u.last_login_at, u.created_at, u.updated_at,
        COALESCE((
          SELECT json_agg(json_build_object(
            'id', r.id,
            'role_name', r.role_name,
            'description', r.description
          ) ORDER BY r.role_name)
          FROM public.user_roles ur
          INNER JOIN public.roles r ON r.id = ur.role_id AND r.tenant_id = u.tenant_id
          WHERE ur.user_id = u.id
        ), '[]'::json) AS roles
      FROM public.users u
      LEFT JOIN public.departments d
        ON d.id = u.department_id AND d.tenant_id = u.tenant_id
      LEFT JOIN public.locations l
        ON l.id = u.location_id AND l.tenant_id = u.tenant_id
      LEFT JOIN public.users mgr
        ON mgr.id = u.reporting_manager_id AND mgr.tenant_id = u.tenant_id
      WHERE u.id = $1 AND u.tenant_id = $2
      `,
      [userId, tenantId],
    );

    if (result.rowCount === 0) {
      throw new NotFoundException('User not found');
    }

    return result.rows[0];
  }

  private async loadAssetInfo(client: any, tenantId: string, userId: string) {
    const history = await client.query(
      `
      SELECT
        asg.id, asg.allocation_number, asg.allocation_date,
        asg.expected_return_date, asg.status, asg.returned_date,
        asg.return_condition, asg.return_remarks,
        a.id AS asset_id, a.asset_code, a.asset_name, a.status AS asset_status,
        c.category_name
      FROM public.asset_assignments asg
      INNER JOIN public.assets a
        ON a.id = asg.asset_id AND a.tenant_id = asg.tenant_id
      LEFT JOIN public.asset_categories c
        ON c.id = a.category_id AND c.tenant_id = a.tenant_id
      WHERE asg.tenant_id = $1 AND asg.employee_id = $2
      ORDER BY asg.created_at DESC
      `,
      [tenantId, userId],
    );

    const rows = history.rows;
    const assignedAssets = rows.filter((row: any) => row.status === 'Active');
    const returned = rows.filter((row: any) => row.status === 'Returned');

    return {
      assignedAssets,
      allocationHistory: rows,
      returnStatus: {
        activeCount: assignedAssets.length,
        returnedCount: returned.length,
        lastReturnedDate: returned[0]?.returned_date ?? null,
        hasActiveAssets: assignedAssets.length > 0,
      },
    };
  }

  private async assertUniqueFields(
    client: any,
    tenantId: string,
    values: {
      email: string;
      employeeId?: string | null;
      username?: string | null;
      excludeUserId?: string;
    },
  ) {
    const exclude = values.excludeUserId ?? null;

    const emailDup = await client.query(
      `SELECT id FROM public.users
        WHERE tenant_id = $1
          AND lower(email) = lower($2)
          AND ($3::uuid IS NULL OR id <> $3::uuid)`,
      [tenantId, values.email, exclude],
    );
    if (emailDup.rowCount > 0) {
      throw new BadRequestException('A user with this email already exists');
    }

    if (values.employeeId) {
      const employeeDup = await client.query(
        `SELECT id FROM public.users
          WHERE tenant_id = $1
            AND lower(employee_id) = lower($2)
            AND ($3::uuid IS NULL OR id <> $3::uuid)`,
        [tenantId, values.employeeId, exclude],
      );
      if (employeeDup.rowCount > 0) {
        throw new BadRequestException('This employee ID is already in use');
      }
    }

    if (values.username) {
      const usernameDup = await client.query(
        `SELECT id FROM public.users
          WHERE tenant_id = $1
            AND lower(username) = lower($2)
            AND ($3::uuid IS NULL OR id <> $3::uuid)`,
        [tenantId, values.username, exclude],
      );
      if (usernameDup.rowCount > 0) {
        throw new BadRequestException('This username is already in use');
      }
    }
  }

  private async generateAvailable(
    client: any,
    tenantId: string,
    kind: 'employee' | 'username',
    base?: string,
  ): Promise<string> {
    if (kind === 'employee') {
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const code = await nextCode(client, tenantId, 'employee', {
          prefix: 'EMP',
          width: 4,
        });
        const exists = await client.query(
          `SELECT 1 FROM public.users
            WHERE tenant_id = $1 AND lower(employee_id) = lower($2)`,
          [tenantId, code],
        );
        if (exists.rowCount === 0) return code;
      }
      throw new BadRequestException('Could not generate an employee ID');
    }

    const root = (base ?? 'user').replace(/[^a-z0-9._-]/gi, '').toLowerCase() || 'user';
    let candidate = root;
    let suffix = 1;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const exists = await client.query(
        `SELECT 1 FROM public.users
          WHERE tenant_id = $1 AND lower(username) = lower($2)`,
        [tenantId, candidate],
      );
      if (exists.rowCount === 0) return candidate;
      suffix += 1;
      candidate = `${root}${suffix}`;
    }
  }

  private async validateReferences(
    client: any,
    tenantId: string,
    input: {
      departmentId?: string | null;
      locationId?: string | null;
      reportingManagerId?: string | null;
      selfId?: string;
      roleIds?: string[];
    },
  ) {
    if (input.departmentId) {
      if (!isUuid(input.departmentId)) {
        throw new BadRequestException('Invalid department');
      }
      const department = await client.query(
        `SELECT id FROM public.departments WHERE id = $1 AND tenant_id = $2`,
        [input.departmentId, tenantId],
      );
      if (department.rowCount === 0) {
        throw new BadRequestException('Invalid department');
      }
    }

    if (input.locationId) {
      if (!isUuid(input.locationId)) {
        throw new BadRequestException('Invalid location');
      }
      const location = await client.query(
        `SELECT id FROM public.locations WHERE id = $1 AND tenant_id = $2`,
        [input.locationId, tenantId],
      );
      if (location.rowCount === 0) {
        throw new BadRequestException('Invalid location');
      }
    }

    if (input.reportingManagerId) {
      if (!isUuid(input.reportingManagerId)) {
        throw new BadRequestException('Invalid reporting manager');
      }
      if (input.selfId && input.reportingManagerId === input.selfId) {
        throw new BadRequestException('A user cannot be their own reporting manager');
      }
      const manager = await client.query(
        `SELECT id FROM public.users WHERE id = $1 AND tenant_id = $2`,
        [input.reportingManagerId, tenantId],
      );
      if (manager.rowCount === 0) {
        throw new BadRequestException('Invalid reporting manager');
      }
    }

    if (input.roleIds !== undefined) {
      const roleIds = input.roleIds ?? [];
      if (roleIds.some((id) => !isUuid(id))) {
        throw new BadRequestException(
          'One or more roles are invalid for this tenant',
        );
      }
      if (roleIds.length > 0) {
        const roles = await client.query(
          `SELECT id FROM public.roles
           WHERE tenant_id = $1 AND id = ANY($2::uuid[])`,
          [tenantId, roleIds],
        );
        if (roles.rowCount !== new Set(roleIds).size) {
          throw new BadRequestException(
            'One or more roles are invalid for this tenant',
          );
        }
      }
    }
  }

  private async ensureActiveAdmin(client: any, tenantId: string) {
    const admins = await client.query(
      `
      SELECT COUNT(*)::int AS count
      FROM public.users u
      INNER JOIN public.user_roles ur ON ur.user_id = u.id
      INNER JOIN public.roles r
        ON r.id = ur.role_id AND r.tenant_id = u.tenant_id
      WHERE u.tenant_id = $1
        AND u.status = 'active'
        AND r.role_name = ANY($2::text[])
      `,
      [tenantId, ADMIN_ROLE_NAMES],
    );
    if (Number(admins.rows[0]?.count ?? 0) === 0) {
      throw new BadRequestException(
        'At least one active Admin / Asset Manager is required',
      );
    }
  }

  async create(input: UserInput, actorId?: string) {
    if (!input.name || !input.name.trim()) {
      throw new BadRequestException('Full name is required');
    }

    if (!input.email || !/^\S+@\S+\.\S+$/.test(input.email)) {
      throw new BadRequestException('A valid email address is required');
    }

    if (!input.password || input.password.length < 6) {
      throw new BadRequestException(
        'Password is required and must be at least 6 characters',
      );
    }

    if (
      input.confirmPassword !== undefined &&
      input.confirmPassword !== input.password
    ) {
      throw new BadRequestException('Password and confirm password do not match');
    }

    const status = input.status ?? 'active';
    if (!VALID_STATUSES.includes(status)) {
      throw new BadRequestException('Invalid account status');
    }

    const rawPassword: string = input.password;
    const email = input.email.trim().toLowerCase();
    const phone = clean(input.phone);
    const gender = clean(input.gender);
    const profilePhoto = clean(input.profilePhoto);
    const employeeType = clean(input.employeeType);
    const employmentStatus = clean(input.employmentStatus) ?? 'Active';
    const dateOfBirth = cleanDate(input.dateOfBirth, 'Date of birth');
    const joiningDate = cleanDate(input.joiningDate, 'Joining date');
    const accountExpiryDate = cleanDate(
      input.accountExpiryDate,
      'Account expiry date',
    );
    const reportingManagerId = clean(input.reportingManagerId);
    const designation = clean(input.designation);

    return this.databaseService.withTenantContext(
      input.tenantId,
      async (client) => {
        await this.validateReferences(client, input.tenantId, {
          departmentId: clean(input.departmentId),
          locationId: clean(input.locationId),
          reportingManagerId,
          roleIds: input.roleIds ?? [],
        });

        let employeeId = clean(input.employeeId);
        if (!employeeId) {
          employeeId = await this.generateAvailable(
            client,
            input.tenantId,
            'employee',
          );
        }

        let username = clean(input.username);
        if (!username) {
          username = await this.generateAvailable(
            client,
            input.tenantId,
            'username',
            email.split('@')[0],
          );
        }

        await this.assertUniqueFields(client, input.tenantId, {
          email,
          employeeId,
          username,
        });

        const passwordHash = await bcrypt.hash(rawPassword, 10);

        let userResult;
        try {
          userResult = await client.query(
            `
            INSERT INTO public.users (
              tenant_id, employee_id, name, email, username,
              department_id, location_id, status, password_hash, designation,
              phone, date_of_birth, profile_photo, gender,
              employee_type, employment_status, joining_date,
              reporting_manager_id, must_change_password, account_expiry_date
            )
            VALUES (
              $1, $2, $3, $4, $5,
              $6, $7, $8, $9, $10,
              $11, $12, $13, $14,
              $15, $16, $17,
              $18, $19, $20
            )
            RETURNING id
            `,
            [
              input.tenantId,
              employeeId,
              input.name.trim(),
              email,
              username,
              clean(input.departmentId),
              clean(input.locationId),
              status,
              passwordHash,
              designation,
              phone,
              dateOfBirth,
              profilePhoto,
              gender,
              employeeType,
              employmentStatus,
              joiningDate,
              reportingManagerId,
              input.mustChangePassword === true,
              accountExpiryDate,
            ],
          );
        } catch (error) {
          const message = dbErrorMessage(error);
          if (message) throw new BadRequestException(message);
          throw error;
        }

        const user = userResult.rows[0];
        const roleIds = input.roleIds ?? [];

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
          newValues: {
            name: input.name.trim(),
            email,
            employeeId,
            username,
            status,
            roleIds,
          },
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
          `SELECT * FROM public.users WHERE id = $1 AND tenant_id = $2`,
          [userId, input.tenantId],
        );

        if (existing.rowCount === 0) {
          throw new NotFoundException('User not found');
        }

        const oldUser = existing.rows[0];

        const nextStatus = input.status ?? oldUser.status;
        if (!VALID_STATUSES.includes(nextStatus)) {
          throw new BadRequestException('Invalid account status');
        }

        if (actorId && actorId === userId && nextStatus !== 'active') {
          throw new BadRequestException('You cannot deactivate your own account');
        }

        if (
          input.email !== undefined &&
          !/^\S+@\S+\.\S+$/.test(input.email)
        ) {
          throw new BadRequestException('A valid email address is required');
        }

        if (
          input.password !== undefined &&
          input.password !== '' &&
          input.password.length < 6
        ) {
          throw new BadRequestException('Password must be at least 6 characters');
        }

        if (
          input.password &&
          input.confirmPassword !== undefined &&
          input.confirmPassword !== input.password
        ) {
          throw new BadRequestException(
            'Password and confirm password do not match',
          );
        }

        const email =
          input.email !== undefined
            ? input.email.trim().toLowerCase()
            : oldUser.email;
        const employeeId =
          input.employeeId !== undefined
            ? clean(input.employeeId) ?? oldUser.employee_id
            : oldUser.employee_id;
        const username =
          input.username !== undefined
            ? clean(input.username) ?? oldUser.username
            : oldUser.username;

        const departmentId =
          input.departmentId === undefined
            ? oldUser.department_id
            : clean(input.departmentId);
        const locationId =
          input.locationId === undefined
            ? oldUser.location_id
            : clean(input.locationId);
        const reportingManagerId =
          input.reportingManagerId === undefined
            ? oldUser.reporting_manager_id
            : clean(input.reportingManagerId);

        await this.validateReferences(client, input.tenantId, {
          departmentId,
          locationId,
          reportingManagerId,
          selfId: userId,
          roleIds: input.roleIds,
        });

        await this.assertUniqueFields(client, input.tenantId, {
          email,
          employeeId,
          username,
          excludeUserId: userId,
        });

        if (input.roleIds !== undefined) {
          await client.query(
            `DELETE FROM public.user_roles WHERE user_id = $1`,
            [userId],
          );

          for (const roleId of new Set(input.roleIds)) {
            await client.query(
              `INSERT INTO public.user_roles (user_id, role_id)
               VALUES ($1, $2) ON CONFLICT DO NOTHING`,
              [userId, roleId],
            );
          }
        }

        let passwordHash = oldUser.password_hash;
        if (typeof input.password === 'string' && input.password.length > 0) {
          passwordHash = await bcrypt.hash(input.password, 10);
        }

        const dateOfBirth =
          input.dateOfBirth === undefined
            ? oldUser.date_of_birth
            : cleanDate(input.dateOfBirth, 'Date of birth');
        const joiningDate =
          input.joiningDate === undefined
            ? oldUser.joining_date
            : cleanDate(input.joiningDate, 'Joining date');
        const accountExpiryDate =
          input.accountExpiryDate === undefined
            ? oldUser.account_expiry_date
            : cleanDate(input.accountExpiryDate, 'Account expiry date');

        let updated;
        try {
          updated = await client.query(
            `
            UPDATE public.users
            SET
              employee_id = $1,
              name = $2,
              email = $3,
              username = $4,
              phone = $5,
              date_of_birth = $6,
              profile_photo = $7,
              gender = $8,
              designation = $9,
              employee_type = $10,
              employment_status = $11,
              joining_date = $12,
              reporting_manager_id = $13,
              department_id = $14,
              location_id = $15,
              status = $16,
              password_hash = $17,
              must_change_password = $18,
              account_expiry_date = $19,
              updated_at = NOW()
            WHERE id = $20 AND tenant_id = $21
            RETURNING id
            `,
            [
              employeeId,
              input.name !== undefined ? input.name.trim() : oldUser.name,
              email,
              username,
              input.phone === undefined ? oldUser.phone : clean(input.phone),
              dateOfBirth,
              input.profilePhoto === undefined
                ? oldUser.profile_photo
                : clean(input.profilePhoto),
              input.gender === undefined ? oldUser.gender : clean(input.gender),
              input.designation === undefined
                ? oldUser.designation
                : clean(input.designation),
              input.employeeType === undefined
                ? oldUser.employee_type
                : clean(input.employeeType),
              input.employmentStatus === undefined
                ? oldUser.employment_status
                : clean(input.employmentStatus) ?? oldUser.employment_status,
              joiningDate,
              reportingManagerId,
              departmentId,
              locationId,
              nextStatus,
              passwordHash,
              input.mustChangePassword === undefined
                ? oldUser.must_change_password
                : input.mustChangePassword === true,
              accountExpiryDate,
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

        // Keep at least one active Admin / Asset Manager in the organization.
        if (input.roleIds !== undefined || nextStatus !== oldUser.status) {
          await this.ensureActiveAdmin(client, input.tenantId);
        }

        await writeAudit(client, {
          tenantId: input.tenantId,
          userId: actorId ?? null,
          module: 'users',
          action:
            nextStatus !== oldUser.status && nextStatus !== 'active'
              ? 'deactivate'
              : 'update',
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
            employeeId,
            name: input.name !== undefined ? input.name.trim() : oldUser.name,
            email,
            status: nextStatus,
            departmentId,
            locationId,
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
         SET password_hash = $1, failed_login_attempts = 0, locked_until = NULL,
             must_change_password = FALSE, updated_at = NOW()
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
