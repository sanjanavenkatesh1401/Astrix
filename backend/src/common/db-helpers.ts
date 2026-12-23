import { PoolClient } from 'pg';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

/** Generate the next sequential code for a tenant, for example AST-000004. */
export async function nextCode(
  client: PoolClient,
  tenantId: string,
  key: string,
  options: { prefix?: string; width?: number; global?: boolean } = {},
): Promise<string> {
  const width = options.width ?? 6;
  const result = await client.query(
    `
    INSERT INTO public.code_counters (tenant_id, counter_key, last_value)
    VALUES ($1, $2, 1)
    ON CONFLICT (tenant_id, counter_key)
    DO UPDATE SET last_value = public.code_counters.last_value + 1
    RETURNING last_value
    `,
    [tenantId, key],
  );
  const value = Number(result.rows[0].last_value);
  const number = String(value).padStart(width, '0');
  return options.prefix ? `${options.prefix}-${number}` : number;
}

export async function writeAudit(
  client: PoolClient,
  entry: {
    tenantId: string;
    userId?: string | null;
    module: string;
    action: string;
    recordId?: string | null;
    oldValues?: unknown;
    newValues?: unknown;
  },
): Promise<void> {
  await client.query(
    `
    INSERT INTO public.audit_logs
      (tenant_id, user_id, module, action, record_id, old_values, new_values)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    `,
    [
      entry.tenantId,
      entry.userId ?? null,
      entry.module,
      entry.action,
      entry.recordId ?? null,
      entry.oldValues === undefined ? null : JSON.stringify(entry.oldValues),
      entry.newValues === undefined ? null : JSON.stringify(entry.newValues),
    ],
  );
}

export async function notify(
  client: PoolClient,
  entry: {
    tenantId: string;
    userId?: string | null;
    type: string;
    message: string;
  },
): Promise<void> {
  await client.query(
    `
    INSERT INTO public.notifications (tenant_id, user_id, notification_type, message)
    VALUES ($1, $2, $3, $4)
    `,
    [entry.tenantId, entry.userId ?? null, entry.type, entry.message],
  );
}

/** Map common PostgreSQL errors to HTTP-friendly errors. */
export function dbErrorMessage(error: any): string | null {
  if (!error || typeof error !== 'object') return null;
  if (error.code === '23505') return 'A record with the same unique value already exists';
  if (error.code === '23503') return 'A related record does not exist';
  if (error.code === '23502') return 'A required field is missing';
  return null;
}
