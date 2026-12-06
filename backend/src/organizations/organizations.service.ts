
import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DatabaseService } from '../database/database.service';

interface CreateOrganizationInput {
  organizationName: string;
  industry?: string;
  country?: string;
  timezone?: string;
  currency?: string;
  status?: string;
  planId?: string;
}

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly databaseService: DatabaseService,
  ) {}

  async findAll() {
    const result = await this.databaseService.getPool().query(`
      SELECT
        id,
        tenant_code,
        organization_name,
        industry,
        country,
        timezone,
        currency,
        status,
        plan_id,
        created_at,
        updated_at
      FROM public.tenants
      ORDER BY organization_name ASC
    `);

    return result.rows;
  }

  async create(input: CreateOrganizationInput) {
    if (!input.organizationName?.trim()) {
      throw new BadRequestException(
        'Organization name is required',
      );
    }

    if (input.planId) {
      const plan = await this.databaseService.getPool().query(
        `SELECT id FROM public.subscription_plans WHERE id = $1`,
        [input.planId],
      );

      if (plan.rowCount === 0) {
        throw new BadRequestException('Invalid subscription plan');
      }
    }

    const tenantCode = `AST-${randomUUID()
      .replace(/-/g, '')
      .slice(0, 10)
      .toUpperCase()}`;

    const result = await this.databaseService.getPool().query(
      `
      INSERT INTO public.tenants (
        tenant_code,
        organization_name,
        industry,
        country,
        timezone,
        currency,
        status,
        plan_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
      `,
      [
        tenantCode,
        input.organizationName.trim(),
        input.industry ?? null,
        input.country ?? null,
        input.timezone ?? null,
        input.currency ?? null,
        input.status ?? 'active',
        input.planId ?? null,
      ],
    );

    return {
      message: 'Organization created successfully',
      organization: result.rows[0],
    };
  }
}
