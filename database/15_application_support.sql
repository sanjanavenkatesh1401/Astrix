-- ASTRIX
-- SRS v2.0 application support: columns, auth helpers, counters, seed data.
-- This script is idempotent and can be run after database/01..13.

-- 1. Columns used by the application that were missing from the initial schema

ALTER TABLE subscription_plans
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS password_hash TEXT,
    ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE asset_assignments
    ADD COLUMN IF NOT EXISTS returned_date DATE,
    ADD COLUMN IF NOT EXISTS return_condition TEXT,
    ADD COLUMN IF NOT EXISTS return_remarks TEXT,
    ADD COLUMN IF NOT EXISTS transferred_from_assignment_id UUID REFERENCES asset_assignments(id);

ALTER TABLE asset_categories
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP;

-- 2. Unique constraints / indexes

CREATE UNIQUE INDEX IF NOT EXISTS uq_subscription_plans_plan_name
    ON subscription_plans (plan_name);

CREATE UNIQUE INDEX IF NOT EXISTS uq_roles_tenant_role_name
    ON roles (tenant_id, role_name);

CREATE INDEX IF NOT EXISTS idx_assets_tenant_status
    ON assets (tenant_id, status);

CREATE INDEX IF NOT EXISTS idx_assignments_tenant_employee
    ON asset_assignments (tenant_id, employee_id, status);

-- 3. Persistent per-tenant code counters (asset IDs, allocation numbers, ...)

CREATE TABLE IF NOT EXISTS code_counters (
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    counter_key VARCHAR(100) NOT NULL,
    last_value INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, counter_key)
);

-- 4. Login helper functions used by AuthService.
--    Returns the login record for an organization code + email.
CREATE OR REPLACE FUNCTION public.auth_get_login_record(
    p_tenant_code VARCHAR,
    p_email VARCHAR
)
RETURNS TABLE (
    user_id UUID,
    tenant_id UUID,
    tenant_code VARCHAR,
    organization_name VARCHAR,
    name VARCHAR,
    email VARCHAR,
    password_hash TEXT,
    account_status VARCHAR,
    locked_until TIMESTAMPTZ,
    failed_login_attempts INTEGER
)
LANGUAGE sql
AS $$
    SELECT
        u.id,
        u.tenant_id,
        t.tenant_code,
        t.organization_name,
        u.name,
        u.email,
        u.password_hash,
        u.status,
        u.locked_until,
        u.failed_login_attempts
    FROM public.users u
    INNER JOIN public.tenants t ON t.id = u.tenant_id
    WHERE lower(t.tenant_code) = lower(p_tenant_code)
      AND lower(u.email) = lower(p_email)
      AND t.status = 'active'
    LIMIT 1;
$$;

-- Record a failed login. Lock the account for 15 minutes after 5 failures.
CREATE OR REPLACE FUNCTION public.auth_record_login_failure(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
    next_failures INTEGER;
BEGIN
    UPDATE public.users
    SET failed_login_attempts = failed_login_attempts + 1,
        locked_until = CASE
            WHEN failed_login_attempts + 1 >= 5
                THEN NOW() + INTERVAL '15 minutes'
            ELSE locked_until
        END,
        updated_at = NOW()
    WHERE id = p_user_id
    RETURNING failed_login_attempts INTO next_failures;
END;
$$;

-- Clear failed logins after a successful login.
CREATE OR REPLACE FUNCTION public.auth_reset_login_failures(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE public.users
    SET failed_login_attempts = 0,
        locked_until = NULL,
        last_login_at = NOW(),
        updated_at = NOW()
    WHERE id = p_user_id;
END;
$$;

-- 5. Subscription plans: Starter, Professional, Enterprise

INSERT INTO public.subscription_plans (plan_name, asset_limit, user_limit, storage_limit, features)
SELECT 'Starter', 100, 10, 1073741824,
       '{"departments": true, "maintenance": true, "warranty": true, "auditLogs": false, "integrations": false, "support": "email"}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM public.subscription_plans WHERE plan_name = 'Starter');

INSERT INTO public.subscription_plans (plan_name, asset_limit, user_limit, storage_limit, features)
SELECT 'Professional', 1000, 50, 10737418240,
       '{"departments": true, "maintenance": true, "warranty": true, "auditLogs": true, "integrations": true, "support": "priority"}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM public.subscription_plans WHERE plan_name = 'Professional');

INSERT INTO public.subscription_plans (plan_name, asset_limit, user_limit, storage_limit, features)
SELECT 'Enterprise', NULL, NULL, 107374182400,
       '{"departments": true, "maintenance": true, "warranty": true, "auditLogs": true, "integrations": true, "support": "dedicated"}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM public.subscription_plans WHERE plan_name = 'Enterprise');

-- 6. Global permission catalog

INSERT INTO public.permissions (permission_code, module, action) VALUES
    ('dashboard.read', 'dashboard', 'read'),
    ('assets.read', 'assets', 'read'),
    ('assets.create', 'assets', 'create'),
    ('assets.update', 'assets', 'update'),
    ('assets.delete', 'assets', 'delete'),
    ('assignments.read', 'assignments', 'read'),
    ('assignments.create', 'assignments', 'create'),
    ('assignments.return', 'assignments', 'return'),
    ('assignments.transfer', 'assignments', 'transfer'),
    ('master_data.read', 'master_data', 'read'),
    ('master_data.create', 'master_data', 'create'),
    ('master_data.update', 'master_data', 'update'),
    ('master_data.delete', 'master_data', 'delete'),
    ('users.read', 'users', 'read'),
    ('users.create', 'users', 'create'),
    ('users.update', 'users', 'update'),
    ('roles.read', 'roles', 'read'),
    ('roles.create', 'roles', 'create'),
    ('roles.update', 'roles', 'update'),
    ('subscriptions.read', 'subscriptions', 'read'),
    ('subscriptions.update', 'subscriptions', 'update'),
    ('maintenance.read', 'maintenance', 'read'),
    ('maintenance.create', 'maintenance', 'create'),
    ('maintenance.update', 'maintenance', 'update'),
    ('warranties.read', 'warranties', 'read'),
    ('warranties.create', 'warranties', 'create'),
    ('warranties.update', 'warranties', 'update'),
    ('notifications.read', 'notifications', 'read'),
    ('audit_logs.read', 'audit_logs', 'read')
ON CONFLICT (permission_code) DO NOTHING;
