import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class UsersService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll(tenantId: string) {
    const result = await this.databaseService.getPool().query(
      `
      SELECT
        u.id,
        u.tenant_id,
        u.employee_id,
        u.name,
        u.email,
        u.department_id,
        d.name AS department_name,
        u.location_id,
        l.name AS location_name,
        u.status,
        u.created_at,
        u.updated_at,
        COALESCE(
          json_agg(
            json_build_object(
              'id', r.id,
              'role_name', r.role_name
            )
          ) FILTER (WHERE r.id IS NOT NULL),
          '[]'
        ) AS roles
      FROM public.users u
      LEFT JOIN public.departments d
        ON d.id = u.department_id
        AND d.tenant_id = u.tenant_id
      LEFT JOIN public.locations l
        ON l.id = u.location_id
        AND l.tenant_id = u.tenant_id
      LEFT JOIN public.user_roles ur
        ON ur.user_id = u.id
      LEFT JOIN public.roles r
        ON r.id = ur.role_id
        AND r.tenant_id = u.tenant_id
      WHERE u.tenant_id = $1
      GROUP BY u.id, d.name, l.name
      ORDER BY u.name ASC
      `,
      [tenantId],
    );

    return result.rows;
  }
}