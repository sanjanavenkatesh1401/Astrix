-- Combine Organization Admin and Asset Manager into "Admin / Asset Manager"
-- and add detailed employee profile fields for User Management.
-- This script is idempotent and keeps existing users, assets and records.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS phone VARCHAR(30),
  ADD COLUMN IF NOT EXISTS date_of_birth DATE,
  ADD COLUMN IF NOT EXISTS profile_photo TEXT,
  ADD COLUMN IF NOT EXISTS gender VARCHAR(30),
  ADD COLUMN IF NOT EXISTS employee_type VARCHAR(50),
  ADD COLUMN IF NOT EXISTS employment_status VARCHAR(30) DEFAULT 'Active',
  ADD COLUMN IF NOT EXISTS joining_date DATE,
  ADD COLUMN IF NOT EXISTS reporting_manager_id UUID REFERENCES public.users(id),
  ADD COLUMN IF NOT EXISTS username VARCHAR(100),
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS account_expiry_date DATE;

-- Give existing users a username from the email local part when it is missing.
DO $$
DECLARE
  usr RECORD;
  base_name TEXT;
  candidate TEXT;
  suffix INTEGER;
BEGIN
  FOR usr IN
    SELECT id, tenant_id, email FROM public.users WHERE username IS NULL
  LOOP
    base_name := lower(split_part(usr.email, '@', 1));
    IF base_name = '' THEN
      base_name := 'user';
    END IF;
    candidate := base_name;
    suffix := 1;
    WHILE EXISTS (
      SELECT 1 FROM public.users u2
       WHERE u2.tenant_id = usr.tenant_id
         AND u2.id <> usr.id
         AND lower(u2.username) = lower(candidate)
    ) LOOP
      suffix := suffix + 1;
      candidate := base_name || suffix::text;
    END LOOP;
    UPDATE public.users SET username = candidate WHERE id = usr.id;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_tenant_employee_id
  ON public.users (tenant_id, employee_id)
  WHERE employee_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_tenant_username
  ON public.users (tenant_id, lower(username))
  WHERE username IS NOT NULL;

-- Login helper: allow email or username, and return account expiry date.
DROP FUNCTION IF EXISTS public.auth_get_login_record(VARCHAR, VARCHAR);

CREATE FUNCTION public.auth_get_login_record(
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
    failed_login_attempts INTEGER,
    account_expiry_date DATE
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
        u.failed_login_attempts,
        u.account_expiry_date
    FROM public.users u
    INNER JOIN public.tenants t ON t.id = u.tenant_id
    WHERE lower(t.tenant_code) = lower(p_tenant_code)
      AND (
        lower(u.email) = lower(p_email)
        OR lower(u.username) = lower(p_email)
      )
      AND t.status = 'active'
    LIMIT 1;
$$;

-- Combine the two administrative roles into one organization role.
DO $$
DECLARE
  t RECORD;
  combined UUID;
  legacy UUID;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.applied_data_migrations
     WHERE name = 'role_and_profile_upgrade_v1'
  ) THEN
    FOR t IN
      SELECT DISTINCT tenant_id
        FROM public.roles
       WHERE scope = 'organization'
         AND role_name IN ('Organization Admin', 'Asset Manager')
    LOOP
      SELECT id INTO combined
        FROM public.roles
       WHERE tenant_id = t.tenant_id
         AND scope = 'organization'
         AND role_name = 'Admin / Asset Manager';

      IF combined IS NULL THEN
        SELECT id INTO legacy
          FROM public.roles
         WHERE tenant_id = t.tenant_id
           AND scope = 'organization'
           AND role_name = 'Organization Admin';
        IF legacy IS NULL THEN
          SELECT id INTO legacy
            FROM public.roles
           WHERE tenant_id = t.tenant_id
             AND scope = 'organization'
             AND role_name = 'Asset Manager';
        END IF;
        IF legacy IS NOT NULL THEN
          UPDATE public.roles
             SET role_name = 'Admin / Asset Manager',
                 description = 'Manages users, roles, assets, assignments, audit logs and organization settings.'
           WHERE id = legacy;
          combined := legacy;
        END IF;
      END IF;

      IF combined IS NOT NULL THEN
        -- Keep every permission from both legacy roles on the combined role.
        INSERT INTO public.role_permissions (role_id, permission_id)
        SELECT DISTINCT combined, rp.permission_id
          FROM public.role_permissions rp
          INNER JOIN public.roles r ON r.id = rp.role_id
         WHERE r.tenant_id = t.tenant_id
           AND r.scope = 'organization'
           AND r.role_name IN ('Organization Admin', 'Asset Manager', 'Admin / Asset Manager')
        ON CONFLICT DO NOTHING;

        -- Guarantee the required administrative permissions.
        INSERT INTO public.role_permissions (role_id, permission_id)
        SELECT combined, p.id
          FROM public.permissions p
         WHERE p.permission_code IN (
           'dashboard.read',
           'assets.read', 'assets.create', 'assets.update', 'assets.delete',
           'assignments.read', 'assignments.create', 'assignments.return', 'assignments.transfer',
           'users.read', 'users.create', 'users.update',
           'roles.read', 'roles.create', 'roles.update',
           'audit_logs.read'
         )
        ON CONFLICT DO NOTHING;

        -- Move people from legacy roles to the combined role.
        INSERT INTO public.user_roles (user_id, role_id)
        SELECT DISTINCT ur.user_id, combined
          FROM public.user_roles ur
          INNER JOIN public.roles r ON r.id = ur.role_id
         WHERE r.tenant_id = t.tenant_id
           AND r.scope = 'organization'
           AND r.role_name IN ('Organization Admin', 'Asset Manager')
        ON CONFLICT DO NOTHING;

        -- Remove the two legacy roles.
        DELETE FROM public.user_roles ur
         USING public.roles r
         WHERE r.id = ur.role_id
           AND r.tenant_id = t.tenant_id
           AND r.scope = 'organization'
           AND r.role_name IN ('Organization Admin', 'Asset Manager');
        DELETE FROM public.role_permissions rp
         USING public.roles r
         WHERE r.id = rp.role_id
           AND r.tenant_id = t.tenant_id
           AND r.scope = 'organization'
           AND r.role_name IN ('Organization Admin', 'Asset Manager');
        DELETE FROM public.roles r
         WHERE r.tenant_id = t.tenant_id
           AND r.scope = 'organization'
           AND r.role_name IN ('Organization Admin', 'Asset Manager');
      END IF;
    END LOOP;

    UPDATE public.roles
       SET description = 'Manages users, roles, assets, assignments, audit logs and organization settings.'
     WHERE scope = 'organization'
       AND role_name = 'Admin / Asset Manager'
       AND (description IS NULL OR description = '' OR description LIKE 'Manages the organization%');

    INSERT INTO public.applied_data_migrations (name)
    VALUES ('role_and_profile_upgrade_v1')
    ON CONFLICT DO NOTHING;
  END IF;
END $$;
