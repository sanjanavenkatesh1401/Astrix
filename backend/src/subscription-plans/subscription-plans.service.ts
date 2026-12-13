import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

interface PlanInput {
  planName: string;
  assetLimit?: number | null;
  userLimit?: number | null;
  storageLimit?: number | null;
  features?: Record<string, any>;
}

@Injectable()
export class SubscriptionPlansService {
  constructor(
    private readonly databaseService: DatabaseService,
  ) {}

  async findAll() {
    const result = await this.databaseService.getPool().query(`
      SELECT
        id,
        plan_name,
        asset_limit,
        user_limit,
        storage_limit,
        features,
        created_at
      FROM public.subscription_plans
      ORDER BY plan_name ASC
    `);

    return result.rows;
  }

  async create(input: PlanInput) {
    if (!input.planName?.trim()) {
      throw new BadRequestException('Plan name is required');
    }

    this.validateLimits(input);

    const result = await this.databaseService.getPool().query(
      `
      INSERT INTO public.subscription_plans (
        plan_name,
        asset_limit,
        user_limit,
        storage_limit,
        features
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
      `,
      [
        input.planName.trim(),
        input.assetLimit ?? null,
        input.userLimit ?? null,
        input.storageLimit ?? null,
        JSON.stringify(input.features ?? {}),
      ],
    );

    return {
      message: 'Subscription plan created successfully',
      plan: result.rows[0],
    };
  }

  async update(id: string, input: Partial<PlanInput>) {
    if (
      input.planName !== undefined &&
      !input.planName.trim()
    ) {
      throw new BadRequestException('Plan name cannot be empty');
    }

    this.validateLimits(input);

    const fields: string[] = [];
    const values: any[] = [];

    const addField = (column: string, value: any) => {
      values.push(value);
      fields.push(`${column} = $${values.length}`);
    };

    if (input.planName !== undefined) {
      addField('plan_name', input.planName.trim());
    }

    if (input.assetLimit !== undefined) {
      addField('asset_limit', input.assetLimit);
    }

    if (input.userLimit !== undefined) {
      addField('user_limit', input.userLimit);
    }

    if (input.storageLimit !== undefined) {
      addField('storage_limit', input.storageLimit);
    }

    if (input.features !== undefined) {
      addField('features', JSON.stringify(input.features));
    }

    if (fields.length === 0) {
      throw new BadRequestException(
        'Provide at least one field to update',
      );
    }

    values.push(id);

    const result = await this.databaseService.getPool().query(
      `
      UPDATE public.subscription_plans
      SET ${fields.join(', ')}
      WHERE id = $${values.length}
      RETURNING *
      `,
      values,
    );

    if (result.rowCount === 0) {
      throw new NotFoundException('Subscription plan not found');
    }

    return {
      message: 'Subscription plan updated successfully',
      plan: result.rows[0],
    };
  }

  private validateLimits(input: Partial<PlanInput>) {
  const limits = [
    input.assetLimit,
    input.userLimit,
    input.storageLimit,
  ];

  for (const limit of limits) {
    if (
      limit !== undefined &&
      limit !== null &&
      (!Number.isInteger(limit) || limit < 0)
    ) {
      throw new BadRequestException(
        'Plan limits must be non-negative whole numbers or null',
      );
    }
  }
}
}