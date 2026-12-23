-- RBAC refinement: employee profile fields, role responsibilities,
-- own-record maintenance scope, and separate SaaS Super Admin role.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS designation VARCHAR(120);

ALTER TABLE public.asset_maintenance
  ADD COLUMN IF NOT EXISTS requested_by UUID REFERENCES public.users(id);

ALTER TABLE public.roles
  ADD COLUMN IF NOT EXISTS scope VARCHAR(20) NOT NULL DEFAULT 'organization';

CREATE TABLE IF NOT EXISTS public.applied_data_migrations (
  name TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
DECLARE
  platform_tenant UUID;
  platform_role UUID;
  astrix UUID;
  it_dept UUID;
  perm_row RECORD;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.applied_data_migrations WHERE name = 'rbac_refinement_v1'
  ) THEN
    -- People-oriented responsibilities for the seeded organization roles.
    UPDATE public.roles
       SET description = 'Manages the organization''s users, assets, settings and workflows.'
     WHERE role_name = 'Organization Admin' AND scope = 'organization';
    UPDATE public.roles
       SET description = 'Manages company assets, asset allocation, transfers and asset records.'
     WHERE role_name = 'Asset Manager' AND scope = 'organization';
    UPDATE public.roles
       SET description = 'Handles maintenance requests and warranty-related responsibilities.'
     WHERE role_name = 'Maintenance Technician' AND scope = 'organization';
    UPDATE public.roles
       SET description = 'Uses assigned company assets and raises maintenance requests.'
     WHERE role_name = 'Department User' AND scope = 'organization';
    UPDATE public.roles
       SET description = 'Reviews authorized organizational records and logs with read-only access.'
     WHERE role_name = 'Auditor' AND scope = 'organization';

    -- Employees must not access organization-wide inventory or master data.
    DELETE FROM public.role_permissions rp
     USING public.roles r, public.permissions p
     WHERE rp.role_id = r.id
       AND rp.permission_id = p.id
       AND r.role_name = 'Department User'
       AND r.scope = 'organization'
       AND p.permission_code IN ('assets.read', 'master_data.read');

    -- Platform-level SaaS Super Admin role, kept separate from organization roles.
    IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE tenant_code = 'PLATFORM') THEN
      INSERT INTO public.tenants (tenant_code, organization_name, industry, country, timezone, currency, status)
      VALUES ('PLATFORM', 'Astrix SaaS Platform', 'Software', 'India', 'Asia/Kolkata', 'INR', 'active');
    END IF;
    SELECT id INTO platform_tenant FROM public.tenants WHERE tenant_code = 'PLATFORM';

    IF NOT EXISTS (
      SELECT 1 FROM public.roles
       WHERE tenant_id = platform_tenant AND role_name = 'SaaS Super Admin'
    ) THEN
      INSERT INTO public.roles (tenant_id, role_name, description, scope)
      VALUES (
        platform_tenant,
        'SaaS Super Admin',
        'Manages the overall SaaS platform, customer organizations and subscriptions.',
        'platform'
      );
    END IF;
    SELECT id INTO platform_role
      FROM public.roles
     WHERE tenant_id = platform_tenant AND role_name = 'SaaS Super Admin';

    FOR perm_row IN
      SELECT id FROM public.permissions
       WHERE permission_code IN ('dashboard.read', 'subscriptions.read', 'subscriptions.update')
    LOOP
      INSERT INTO public.role_permissions (role_id, permission_id)
      VALUES (platform_role, perm_row.id)
      ON CONFLICT DO NOTHING;
    END LOOP;

    -- Demo organization profile data.
    SELECT id INTO astrix FROM public.tenants WHERE tenant_code = 'ASTRIX';
    IF astrix IS NOT NULL THEN
      SELECT id INTO it_dept
        FROM public.departments
       WHERE tenant_id = astrix AND department_code = 'IT';

      IF it_dept IS NOT NULL THEN
        UPDATE public.users
           SET department_id = it_dept
         WHERE tenant_id = astrix
           AND email = 'neha.employee@astrix.local'
           AND department_id IS NULL;
      END IF;

      UPDATE public.users SET designation = 'System Administrator'
       WHERE tenant_id = astrix AND email = 'admin@astrix.local' AND designation IS NULL;
      UPDATE public.users SET designation = 'Asset Manager'
       WHERE tenant_id = astrix AND email = 'priya.manager@astrix.local' AND designation IS NULL;
      UPDATE public.users SET designation = 'Maintenance Engineer'
       WHERE tenant_id = astrix AND email = 'arjun.tech@astrix.local' AND designation IS NULL;
      UPDATE public.users SET designation = 'IT Support Executive'
       WHERE tenant_id = astrix AND email = 'neha.employee@astrix.local' AND designation IS NULL;
      UPDATE public.users SET designation = 'Internal Auditor'
       WHERE tenant_id = astrix AND email = 'vikram.auditor@astrix.local' AND designation IS NULL;
    END IF;

    INSERT INTO public.applied_data_migrations (name)
    VALUES ('rbac_refinement_v1')
    ON CONFLICT DO NOTHING;
  END IF;
END $$;
