import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class DashboardService {
  constructor(private readonly databaseService: DatabaseService) {}

  async getDashboard(user: any) {
    const pool = this.databaseService.getPool();
    const tenantId = user.tenantId;
    const isAdmin =
      user.permissions.includes('users.read') ||
      user.permissions.includes('assets.create');

    const subscription = await pool.query(
      `
      SELECT ts.id, ts.start_date, ts.end_date, ts.status,
             sp.id AS plan_id, sp.plan_name, sp.asset_limit, sp.user_limit,
             sp.storage_limit, sp.features
      FROM public.tenant_subscriptions ts
      INNER JOIN public.subscription_plans sp ON sp.id = ts.plan_id
      WHERE ts.tenant_id = $1
      ORDER BY (ts.status = 'active') DESC, ts.start_date DESC
      LIMIT 1
      `,
      [tenantId],
    );

    const usage = await pool.query(
      `
      SELECT
        (SELECT COUNT(*)::int FROM public.assets WHERE tenant_id = $1) AS asset_count,
        (SELECT COUNT(*)::int FROM public.users WHERE tenant_id = $1) AS user_count,
        (SELECT COUNT(*)::int FROM public.departments WHERE tenant_id = $1) AS department_count,
        (SELECT COUNT(*)::int FROM public.locations WHERE tenant_id = $1) AS location_count,
        (SELECT COUNT(*)::int FROM public.asset_categories WHERE tenant_id = $1) AS category_count,
        (SELECT COUNT(*)::int FROM public.asset_assignments
          WHERE tenant_id = $1 AND status = 'Active') AS active_assignment_count,
        (SELECT COUNT(*)::int FROM public.asset_maintenance
          WHERE tenant_id = $1 AND status IN ('Open', 'In Progress')) AS open_maintenance_count,
        (SELECT COUNT(*)::int FROM public.asset_warranties
          WHERE tenant_id = $1 AND warranty_end_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days') AS expiring_warranty_count
      `,
      [tenantId],
    );

    const mine = await pool.query(
      `
      SELECT
        (SELECT COUNT(*)::int FROM public.asset_assignments
          WHERE tenant_id = $1 AND employee_id = $2 AND status = 'Active') AS my_active_assignment_count,
        (SELECT COUNT(*)::int FROM public.notifications
          WHERE tenant_id = $1 AND (user_id = $2 OR user_id IS NULL) AND status <> 'read') AS unread_notification_count
      `,
      [tenantId, user.id],
    );

    const myAssignments = await pool.query(
      `
      SELECT asg.id, asg.allocation_number, asg.allocation_date,
             asg.expected_return_date, asg.status,
             a.id AS asset_id, a.asset_code, a.asset_name, a.status AS asset_status,
             c.category_name
      FROM public.asset_assignments asg
      INNER JOIN public.assets a ON a.id = asg.asset_id
      LEFT JOIN public.asset_categories c ON c.id = a.category_id
      WHERE asg.tenant_id = $1 AND asg.employee_id = $2 AND asg.status = 'Active'
      ORDER BY asg.allocation_date DESC
      `,
      [tenantId, user.id],
    );

    const profileResult = await pool.query(
      `
      SELECT u.name, u.email, u.designation, d.name AS department_name
      FROM public.users u
      LEFT JOIN public.departments d
        ON d.id = u.department_id AND d.tenant_id = u.tenant_id
      WHERE u.id = $1 AND u.tenant_id = $2
      `,
      [user.id, tenantId],
    );
    const profile = profileResult.rows[0] ?? {};

    const response: any = {
      scope: isAdmin ? 'admin' : 'user',
      organizationName: user.organizationName,
      tenantCode: user.tenantCode,
      roles: user.roles,
      profile: {
        id: user.id,
        name: profile.name ?? user.name,
        email: profile.email ?? user.email,
        departmentName: profile.department_name ?? null,
        designation: profile.designation ?? null,
        roles: user.roles,
      },
      myAssignments: myAssignments.rows,
    };

    if (isAdmin) {
      response.usage = { ...usage.rows[0], ...mine.rows[0] };
      if (user.permissions.includes('subscriptions.read')) {
        response.subscription = subscription.rows[0] ?? null;
      }
    } else {
      response.usage = { ...mine.rows[0] };
    }

    if (isAdmin) {
      const byStatus = await pool.query(
        `
        SELECT status, COUNT(*)::int AS count
        FROM public.assets
        WHERE tenant_id = $1
        GROUP BY status
        ORDER BY count DESC
        `,
        [tenantId],
      );

      const byCategory = await pool.query(
        `
        SELECT COALESCE(c.category_name, 'Uncategorized') AS category_name,
               COUNT(*)::int AS count
        FROM public.assets a
        LEFT JOIN public.asset_categories c ON c.id = a.category_id
        WHERE a.tenant_id = $1
        GROUP BY c.category_name
        ORDER BY count DESC
        `,
        [tenantId],
      );

      const recentAudit = await pool.query(
        `
        SELECT al.id, al.module, al.action, al.record_id, al."timestamp",
               u.name AS user_name
        FROM public.audit_logs al
        LEFT JOIN public.users u ON u.id = al.user_id
        WHERE al.tenant_id = $1
        ORDER BY al."timestamp" DESC
        LIMIT 8
        `,
        [tenantId],
      );

      const warranties = await pool.query(
        `
        SELECT w.id, w.warranty_provider, w.warranty_end_date,
               a.asset_code, a.asset_name
        FROM public.asset_warranties w
        INNER JOIN public.assets a ON a.id = w.asset_id
        WHERE w.tenant_id = $1 AND w.warranty_end_date >= CURRENT_DATE
        ORDER BY w.warranty_end_date ASC
        LIMIT 5
        `,
        [tenantId],
      );

      const maintenance = await pool.query(
        `
        SELECT m.id, m.maintenance_type, m.status, m.scheduled_date,
               m.issue_description, a.asset_code, a.asset_name
        FROM public.asset_maintenance m
        INNER JOIN public.assets a ON a.id = m.asset_id
        WHERE m.tenant_id = $1 AND m.status IN ('Open', 'In Progress')
        ORDER BY m.created_at DESC
        LIMIT 5
        `,
        [tenantId],
      );

      const recentAssignments = await pool.query(
        `
        SELECT asg.id, asg.allocation_number, asg.allocation_date,
               asg.expected_return_date, asg.status,
               a.asset_code, a.asset_name,
               emp.name AS employee_name,
               d.name AS department_name
        FROM public.asset_assignments asg
        INNER JOIN public.assets a
          ON a.id = asg.asset_id AND a.tenant_id = asg.tenant_id
        INNER JOIN public.users emp
          ON emp.id = asg.employee_id AND emp.tenant_id = asg.tenant_id
        LEFT JOIN public.departments d
          ON d.id = asg.department_id AND d.tenant_id = asg.tenant_id
        WHERE asg.tenant_id = $1 AND asg.status = 'Active'
        ORDER BY asg.allocation_date DESC, asg.created_at DESC
        LIMIT 8
        `,
        [tenantId],
      );

      response.assetsByStatus = byStatus.rows;
      response.assetsByCategory = byCategory.rows;
      if (user.permissions.includes('audit_logs.read')) {
        response.recentAudit = recentAudit.rows;
      }
      if (user.permissions.includes('assignments.read')) {
        response.recentAssignments = recentAssignments.rows;
      }
      response.upcomingWarranties = warranties.rows;
      response.openMaintenance = maintenance.rows;
    } else {
      const myMaintenance = await pool.query(
        `
        SELECT m.id, m.maintenance_type, m.status, m.issue_description,
               m.scheduled_date, a.asset_code, a.asset_name
        FROM public.asset_maintenance m
        INNER JOIN public.assets a ON a.id = m.asset_id
        LEFT JOIN public.asset_assignments asg
          ON asg.asset_id = a.id AND asg.tenant_id = m.tenant_id
         AND asg.status = 'Active' AND asg.employee_id = $2
        WHERE m.tenant_id = $1 AND (asg.employee_id = $2 OR m.requested_by = $2)
        ORDER BY m.created_at DESC
        LIMIT 5
        `,
        [tenantId, user.id],
      );
      response.myMaintenance = myMaintenance.rows;
    }

    return response;
  }
}
