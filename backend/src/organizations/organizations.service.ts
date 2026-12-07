import {
  Injectable,
  BadRequestException,
  NotFoundException,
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

interface UpdateOrganizationInput {
  organizationName?: string;
  industry?: string;
  country?: string;
  timezone?: string;
  currency?: string;
  status?: string;
  planId?: string | null;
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

  async update(
    id: string,
    input: UpdateOrganizationInput,
  ) {
    if (
      input.organizationName !== undefined &&
      !input.organizationName.trim()
    ) {
      throw new BadRequestException(
        'Organization name cannot be empty',
      );
    }

    if (
      input.status !== undefined &&
      !['active', 'suspended', 'inactive'].includes(input.status)
    ) {
      throw new BadRequestException(
        'Status must be active, suspended, or inactive',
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

    const fields: string[] = [];
    const values: any[] = [];

    const addField = (column: string, value: any) => {
      values.push(value);
      fields.push(`${column} = $${values.length}`);
    };

    if (input.organizationName !== undefined) {
      addField('organization_name', input.organizationName.trim());
    }

    if (input.industry !== undefined) {
      addField('industry', input.industry);
    }

    if (input.country !== undefined) {
      addField('country', input.country);
    }

    if (input.timezone !== undefined) {
      addField('timezone', input.timezone);
    }

    if (input.currency !== undefined) {
      addField('currency', input.currency);
    }

    if (input.status !== undefined) {
      addField('status', input.status);
    }

    if (input.planId !== undefined) {
      addField('plan_id', input.planId);
    }

    if (fields.length === 0) {
      throw new BadRequestException(
        'Provide at least one field to update',
      );
    }

    fields.push('updated_at = NOW()');
    values.push(id);

    const result = await this.databaseService.getPool().query(
      `
      UPDATE public.tenants
      SET ${fields.join(', ')}
      WHERE id = $${values.length}
      RETURNING *
      `,
      values,
    );

    if (result.rowCount === 0) {
      throw new NotFoundException('Organization not found');
    }

    return {
      message: 'Organization updated successfully',
      organization: result.rows[0],
    };
  }
}