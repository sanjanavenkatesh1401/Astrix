import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { dbErrorMessage, writeAudit } from '../common/db-helpers';

@Injectable()
export class RolesService {
  constructor(private readonly databaseService: DatabaseService) {}

  async listPermissions() {
    const result = await this.databaseService.getPool().query(
      `
      SELECT id, permission_code, module, action
      FROM public.permissions
      ORDER BY module, action
      `,
    );
    return result.rows;
  }

  async findAll(tenantId: string) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const result = await client.query(
        `
        SELECT
          r.id,
          r.tenant_id,
          r.role_name,
          r.description,
          COALESCE(
            json_agg(json_build_object(
              'id', p.id,
              'permission_code', p.permission_code,
              'module', p.module,
              'action', p.action
            )) FILTER (WHERE p.id IS NOT NULL),
            '[]'
          ) AS permissions
        FROM public.roles r
        LEFT JOIN public.role_permissions rp ON rp.role_id = r.id
        LEFT JOIN public.permissions p ON p.id = rp.permission_id
        WHERE r.tenant_id = $1 AND r.scope = 'organization'
        GROUP BY r.id
        ORDER BY r.role_name ASC
        `,
        [tenantId],
      );

      return result.rows;
    });
  }

  async listPeople(tenantId: string) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const result = await client.query(
        `
        SELECT
          u.id, u.employee_id, u.name, u.email, u.status,
          u.designation, u.department_id,
          d.name AS department_name,
          COALESCE((
            SELECT json_agg(json_build_object(
              'id', rr.id,
              'role_name', rr.role_name,
              'description', rr.description
            ))
            FROM (
              SELECT DISTINCT r.id, r.role_name, r.description
              FROM public.user_roles ur
              INNER JOIN public.roles r
                ON r.id = ur.role_id AND r.tenant_id = u.tenant_id
              WHERE ur.user_id = u.id AND r.scope = 'organization'
            ) rr
          ), '[]'::json) AS roles,
          COALESCE((
            SELECT json_agg(DISTINCT p.permission_code)
            FROM public.user_roles ur
            INNER JOIN public.roles r
              ON r.id = ur.role_id AND r.tenant_id = u.tenant_id
            INNER JOIN public.role_permissions rp ON rp.role_id = r.id
            INNER JOIN public.permissions p ON p.id = rp.permission_id
            WHERE ur.user_id = u.id AND r.scope = 'organization'
          ), '[]'::json) AS permissions
        FROM public.users u
        LEFT JOIN public.departments d
          ON d.id = u.department_id AND d.tenant_id = u.tenant_id
        WHERE u.tenant_id = $1
        ORDER BY (u.status = 'active') DESC, u.name ASC
        `,
        [tenantId],
      );

      return result.rows.map((row: any) => ({
        ...row,
        roles: Array.isArray(row.roles) ? row.roles : [],
        permissions: Array.isArray(row.permissions) ? row.permissions : [],
      }));
    });
  }

  async create(
    tenantId: string,
    roleName: string,
    description?: string,
    permissionIds?: string[],
    actorId?: string,
  ) {
    if (!roleName?.trim()) {
      throw new BadRequestException('Role name is required');
    }

    return this.databaseService.withTenantContext(tenantId, async (client) => {
      let result;
      try {
        result = await client.query(
          `
          INSERT INTO public.roles (tenant_id, role_name, description)
          VALUES ($1, $2, $3)
          RETURNING *
          `,
          [tenantId, roleName.trim(), description ?? null],
        );
      } catch (error) {
        const message = dbErrorMessage(error);
        if (message) throw new BadRequestException(message);
        throw error;
      }

      if (Array.isArray(permissionIds)) {
        await this.replacePermissions(
          client,
          tenantId,
          result.rows[0].id,
          permissionIds,
        );
      }

      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'roles',
        action: 'create',
        recordId: result.rows[0].id,
        newValues: { roleName: result.rows[0].role_name, permissionIds },
      });

      return {
        message: 'Role created successfully',
        role: await this.findOne(tenantId, result.rows[0].id, client),
      };
    });
  }

  async update(
    tenantId: string,
    roleId: string,
    input: {
      roleName?: string;
      description?: string;
      permissionIds?: string[];
    },
    actorId?: string,
  ) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.roles WHERE id = $1 AND tenant_id = $2`,
        [roleId, tenantId],
      );

      if (existing.rowCount === 0) {
        throw new NotFoundException('Role not found');
      }

      if (input.roleName !== undefined && !input.roleName.trim()) {
        throw new BadRequestException('Role name cannot be empty');
      }

      const fields: string[] = [];
      const values: any[] = [];
      const addField = (column: string, value: any) => {
        values.push(value);
        fields.push(`${column} = $${values.length}`);
      };

      if (input.roleName !== undefined) addField('role_name', input.roleName.trim());
      if (input.description !== undefined) addField('description', input.description);

      if (fields.length > 0) {
        values.push(roleId, tenantId);
        try {
          await client.query(
            `UPDATE public.roles SET ${fields.join(', ')}
             WHERE id = $${values.length - 1} AND tenant_id = $${values.length}`,
            values,
          );
        } catch (error) {
          const message = dbErrorMessage(error);
          if (message) throw new BadRequestException(message);
          throw error;
        }
      }

      if (Array.isArray(input.permissionIds)) {
        await this.replacePermissions(client, tenantId, roleId, input.permissionIds);
      }

      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'roles',
        action: 'update',
        recordId: roleId,
        oldValues: {
          roleName: existing.rows[0].role_name,
          description: existing.rows[0].description,
        },
        newValues: input,
      });

      return {
        message: 'Role updated successfully',
        role: await this.findOne(tenantId, roleId, client),
      };
    });
  }

  private async replacePermissions(
    client: any,
    tenantId: string,
    roleId: string,
    permissionIds: string[],
  ) {
    const unique = [...new Set(permissionIds)];
    if (unique.length > 0) {
      const valid = await client.query(
        `SELECT id FROM public.permissions WHERE id = ANY($1::uuid[])`,
        [unique],
      );
      if (valid.rowCount !== unique.length) {
        throw new BadRequestException('One or more permissions are invalid');
      }
    }

    await client.query(
      `DELETE FROM public.role_permissions WHERE role_id = $1`,
      [roleId],
    );

    for (const permissionId of unique) {
      await client.query(
        `INSERT INTO public.role_permissions (role_id, permission_id)
         VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [roleId, permissionId],
      );
    }
  }

  private async findOne(tenantId: string, roleId: string, client?: any) {
    const runner = client ?? this.databaseService.getPool();
    const result = await runner.query(
      `
      SELECT
        r.id, r.tenant_id, r.role_name, r.description,
        COALESCE((
          SELECT json_agg(json_build_object(
            'id', p.id,
            'permission_code', p.permission_code,
            'module', p.module,
            'action', p.action
          ))
          FROM public.role_permissions rp
          INNER JOIN public.permissions p ON p.id = rp.permission_id
          WHERE rp.role_id = r.id
        ), '[]'::json) AS permissions
      FROM public.roles r
      WHERE r.id = $1 AND r.tenant_id = $2
      `,
      [roleId, tenantId],
    );
    return result.rows[0];
  }
}
