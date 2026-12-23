import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { DatabaseService } from '../database/database.service';
import { writeAudit } from '../common/db-helpers';

interface CreateSubscriptionInput {
  tenantId: string;
  planId: string;
  startDate?: string;
  endDate?: string;
  status?: string;
}

interface UpdateSubscriptionInput {
  planId?: string;
  startDate?: string;
  endDate?: string;
  status?: string;
}

const SUBSCRIPTION_STATUSES = ['active', 'suspended', 'expired', 'cancelled'];

@Injectable()
export class TenantSubscriptionsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll(tenantId: string) {
    const result = await this.databaseService.getPool().query(
      `
      SELECT
        ts.id,
        ts.tenant_id,
        t.organization_name,
        ts.plan_id,
        sp.plan_name,
        sp.asset_limit,
        sp.user_limit,
        sp.storage_limit,
        sp.features,
        ts.start_date,
        ts.end_date,
        ts.status
      FROM public.tenant_subscriptions ts
      INNER JOIN public.tenants t
        ON t.id = ts.tenant_id
      INNER JOIN public.subscription_plans sp
        ON sp.id = ts.plan_id
      WHERE ts.tenant_id = $1
      ORDER BY ts.start_date DESC, ts.id
      `,
      [tenantId],
    );

    return result.rows;
  }

  async create(input: CreateSubscriptionInput, actorId?: string) {
    if (!input.tenantId || !input.planId) {
      throw new BadRequestException(
        'Organization ID and subscription plan ID are required',
      );
    }

    const client = await this.databaseService.getPool().connect();

    try {
      await client.query('BEGIN');

      const tenant = await client.query(
        `SELECT id FROM public.tenants WHERE id = $1`,
        [input.tenantId],
      );

      if (tenant.rowCount === 0) {
        throw new NotFoundException('Organization not found');
      }

      const plan = await client.query(
        `SELECT id FROM public.subscription_plans WHERE id = $1`,
        [input.planId],
      );

      if (plan.rowCount === 0) {
        throw new NotFoundException('Subscription plan not found');
      }

      const status = input.status ?? 'active';

      if (!SUBSCRIPTION_STATUSES.includes(status)) {
        throw new BadRequestException('Invalid subscription status');
      }

      if (
        input.startDate &&
        input.endDate &&
        new Date(input.endDate) < new Date(input.startDate)
      ) {
        throw new BadRequestException(
          'End date cannot be earlier than start date',
        );
      }

      const subscription = await client.query(
        `
        INSERT INTO public.tenant_subscriptions (
          tenant_id,
          plan_id,
          start_date,
          end_date,
          status
        )
        VALUES (
          $1,
          $2,
          COALESCE($3::date, CURRENT_DATE),
          $4,
          $5
        )
        RETURNING *
        `,
        [
          input.tenantId,
          input.planId,
          input.startDate ?? null,
          input.endDate ?? null,
          status,
        ],
      );

      if (status === 'active') {
        await client.query(
          `UPDATE public.tenant_subscriptions
           SET status = 'cancelled'
           WHERE tenant_id = $1 AND id <> $2 AND status = 'active'`,
          [input.tenantId, subscription.rows[0].id],
        );
      }

      await client.query(
        `
        UPDATE public.tenants
        SET plan_id = $1,
            updated_at = NOW()
        WHERE id = $2
        `,
        [input.planId, input.tenantId],
      );

      await writeAudit(client, {
        tenantId: input.tenantId,
        userId: actorId ?? null,
        module: 'subscriptions',
        action: 'create',
        recordId: subscription.rows[0].id,
        newValues: subscription.rows[0],
      });

      await client.query('COMMIT');

      return {
        message: 'Subscription assigned successfully',
        subscription: subscription.rows[0],
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async update(
    id: string,
    tenantId: string,
    input: UpdateSubscriptionInput,
    actorId?: string,
  ) {
    const client = await this.databaseService.getPool().connect();

    try {
      await client.query('BEGIN');

      const existing = await client.query(
        `
        SELECT id, tenant_id, plan_id, start_date, end_date, status
        FROM public.tenant_subscriptions
        WHERE id = $1 AND tenant_id = $2
        `,
        [id, tenantId],
      );

      if (existing.rowCount === 0) {
        throw new NotFoundException('Subscription not found');
      }

      const current = existing.rows[0];

      if (input.planId) {
        const plan = await client.query(
          `SELECT id FROM public.subscription_plans WHERE id = $1`,
          [input.planId],
        );

        if (plan.rowCount === 0) {
          throw new NotFoundException('Subscription plan not found');
        }
      }

      if (
        input.status !== undefined &&
        !SUBSCRIPTION_STATUSES.includes(input.status)
      ) {
        throw new BadRequestException('Invalid subscription status');
      }

      const nextStart = input.startDate ?? current.start_date;
      const nextEnd = input.endDate ?? current.end_date;
      if (nextStart && nextEnd && new Date(nextEnd) < new Date(nextStart)) {
        throw new BadRequestException(
          'End date cannot be earlier than start date',
        );
      }

      const fields: string[] = [];
      const values: any[] = [];

      const addField = (column: string, value: any) => {
        values.push(value);
        fields.push(`${column} = $${values.length}`);
      };

      if (input.planId !== undefined) addField('plan_id', input.planId);
      if (input.startDate !== undefined) addField('start_date', input.startDate);
      if (input.endDate !== undefined) addField('end_date', input.endDate);
      if (input.status !== undefined) addField('status', input.status);

      if (fields.length === 0) {
        throw new BadRequestException('Provide at least one field to update');
      }

      values.push(id, tenantId);

      const updated = await client.query(
        `
        UPDATE public.tenant_subscriptions
        SET ${fields.join(', ')}
        WHERE id = $${values.length - 1} AND tenant_id = $${values.length}
        RETURNING *
        `,
        values,
      );

      if (input.status === 'active') {
        await client.query(
          `UPDATE public.tenant_subscriptions
           SET status = 'cancelled'
           WHERE tenant_id = $1 AND id <> $2 AND status = 'active'`,
          [tenantId, id],
        );
      }

      if (input.planId !== undefined) {
        await client.query(
          `
          UPDATE public.tenants
          SET plan_id = $1,
              updated_at = NOW()
          WHERE id = $2
          `,
          [input.planId, current.tenant_id],
        );
      }

      await writeAudit(client, {
        tenantId,
        userId: actorId ?? null,
        module: 'subscriptions',
        action: 'update',
        recordId: id,
        oldValues: current,
        newValues: updated.rows[0],
      });

      await client.query('COMMIT');

      return {
        message: 'Subscription updated successfully',
        subscription: updated.rows[0],
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
