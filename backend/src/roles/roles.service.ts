import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class RolesService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll(tenantId: string) {
    const result = await this.databaseService.getPool().query(
      `
      SELECT
        r.id,
        r.tenant_id,
        r.role_name,
        r.description,
        COALESCE(
          json_agg(
            json_build_object(
              'id', p.id,
              'permission_code', p.permission_code,
              'module', p.module,
              'action', p.action
            )
          ) FILTER (WHERE p.id IS NOT NULL),
          '[]'
        ) AS permissions
      FROM public.roles r
      LEFT JOIN public.role_permissions rp
        ON rp.role_id = r.id
      LEFT JOIN public.permissions p
        ON p.id = rp.permission_id
      WHERE r.tenant_id = $1
      GROUP BY r.id
      ORDER BY r.role_name ASC
      `,
      [tenantId],
    );

    return result.rows;
  }
}