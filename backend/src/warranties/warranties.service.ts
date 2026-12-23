import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { isUuid, writeAudit } from '../common/db-helpers';

@Injectable()
export class WarrantiesService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll(tenantId: string, filters: any = {}) {
    const assetId = isUuid(filters.assetId) ? filters.assetId : null;
    const result = await this.databaseService.getPool().query(
      `
      SELECT
        w.id, w.asset_id, a.asset_code, a.asset_name,
        w.warranty_provider, w.warranty_start_date, w.warranty_end_date,
        w.warranty_terms,
        CASE WHEN w.warranty_end_date < CURRENT_DATE THEN 'Expired' ELSE w.status END AS status,
        (w.warranty_end_date - CURRENT_DATE) AS days_remaining,
        w.created_at, w.updated_at
      FROM public.asset_warranties w
      INNER JOIN public.assets a
        ON a.id = w.asset_id AND a.tenant_id = w.tenant_id
      WHERE w.tenant_id = $1
        AND ($2::uuid IS NULL OR w.asset_id = $2::uuid)
      ORDER BY w.warranty_end_date ASC
      `,
      [tenantId, assetId],
    );
    return result.rows;
  }

  async create(tenantId: string, input: any, actorId?: string) {
    if (!isUuid(input.assetId)) {
      throw new BadRequestException('Asset is required');
    }
    if (!input.warrantyEndDate) {
      throw new BadRequestException('Warranty end date is required');
    }
    if (input.warrantyStartDate && input.warrantyEndDate < input.warrantyStartDate) {
      throw new BadRequestException('Warranty end date cannot be earlier than start date');
    }

    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const asset = await client.query(
        `SELECT id FROM public.assets WHERE id = $1 AND tenant_id = $2`,
        [input.assetId, tenantId],
      );
      if (asset.rowCount === 0) {
        throw new BadRequestException('Invalid asset');
      }

      const inserted = await client.query(
        `
        INSERT INTO public.asset_warranties (
          tenant_id, asset_id, warranty_provider, warranty_start_date,
          warranty_end_date, warranty_terms, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *
        `,
        [
          tenantId,
          input.assetId,
          input.warrantyProvider ?? null,
          input.warrantyStartDate || null,
          input.warrantyEndDate,
          input.warrantyTerms ?? null,
          input.status ?? 'Active',
        ],
      );

      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'warranties',
        action: 'create',
        recordId: inserted.rows[0].id,
        newValues: inserted.rows[0],
      });

      return { message: 'Warranty recorded successfully', warranty: inserted.rows[0] };
    });
  }

  async update(tenantId: string, id: string, input: any, actorId?: string) {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.asset_warranties WHERE id = $1 AND tenant_id = $2`,
        [id, tenantId],
      );
      if (existing.rowCount === 0) {
        throw new NotFoundException('Warranty record not found');
      }
      const record = existing.rows[0];

      const start = input.warrantyStartDate !== undefined ? input.warrantyStartDate || null : record.warranty_start_date;
      const end = input.warrantyEndDate ?? record.warranty_end_date;
      if (!end) {
        throw new BadRequestException('Warranty end date is required');
      }
      if (start && end < start) {
        throw new BadRequestException('Warranty end date cannot be earlier than start date');
      }

      const updated = await client.query(
        `
        UPDATE public.asset_warranties
        SET warranty_provider = $1,
            warranty_start_date = $2,
            warranty_end_date = $3,
            warranty_terms = $4,
            status = $5,
            updated_at = NOW()
        WHERE id = $6 AND tenant_id = $7
        RETURNING *
        `,
        [
          input.warrantyProvider !== undefined ? input.warrantyProvider : record.warranty_provider,
          start,
          end,
          input.warrantyTerms !== undefined ? input.warrantyTerms : record.warranty_terms,
          input.status ?? record.status,
          id,
          tenantId,
        ],
      );

      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'warranties',
        action: 'update',
        recordId: id,
        oldValues: record,
        newValues: updated.rows[0],
      });

      return { message: 'Warranty updated successfully', warranty: updated.rows[0] };
    });
  }
}
