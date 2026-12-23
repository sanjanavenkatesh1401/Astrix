import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { isUuid } from '../common/db-helpers';

@Injectable()
export class AuditService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll(tenantId: string, filters: any = {}) {
    const moduleFilter = typeof filters.module === 'string' ? filters.module : '';
    const actionFilter = typeof filters.action === 'string' ? filters.action : '';
    const userId = isUuid(filters.userId) ? filters.userId : null;
    const recordId = isUuid(filters.recordId) ? filters.recordId : null;
    const limit = Math.min(Math.max(Number(filters.limit) || 100, 1), 500);

    const result = await this.databaseService.getPool().query(
      `
      SELECT
        al.id, al.module, al.action, al.record_id,
        al.old_values, al.new_values, al."timestamp",
        al.user_id, u.name AS user_name, u.email AS user_email
      FROM public.audit_logs al
      LEFT JOIN public.users u ON u.id = al.user_id
      WHERE al.tenant_id = $1
        AND ($2 = '' OR al.module = $2)
        AND ($3 = '' OR al.action = $3)
        AND ($4::uuid IS NULL OR al.user_id = $4::uuid)
        AND ($5::uuid IS NULL OR al.record_id = $5::uuid)
      ORDER BY al."timestamp" DESC
      LIMIT $6
      `,
      [tenantId, moduleFilter, actionFilter, userId, recordId, limit],
    );

    return result.rows;
  }
}
