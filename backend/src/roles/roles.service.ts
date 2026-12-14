
import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class RolesService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll(tenantId: string) {
    return this.databaseService.withTenantContext(
      tenantId,
      async (client) => {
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
          WHERE r.tenant_id = $1
          GROUP BY r.id
          ORDER BY r.role_name ASC
          `,
          [tenantId],
        );

        return result.rows;
      },
    );
  }

  async create(
    tenantId: string,
    roleName: string,
    description?: string,
  ) {
    if (!roleName?.trim()) {
      throw new BadRequestException('Role name is required');
    }

    return this.databaseService.withTenantContext(
      tenantId,
      async (client) => {
        const result = await client.query(
          `
          INSERT INTO public.roles (
            id, tenant_id, role_name, description
          )
          VALUES (gen_random_uuid(), $1, $2, $3)
          RETURNING *
          `,
          [tenantId, roleName.trim(), description ?? null],
        );

        return {
          message: 'Role created successfully',
          role: result.rows[0],
        };
      },
    );
  }
}
