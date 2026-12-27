// Plain-language labels for permissions and role responsibilities.

export const PERMISSION_LABELS: Record<string, string> = {
  'dashboard.read': 'View dashboard',
  'assets.read': 'View organization assets',
  'assets.create': 'Register new assets',
  'assets.update': 'Update asset records',
  'assets.delete': 'Retire assets',
  'assignments.read': 'View assignments',
  'assignments.create': 'Assign assets to employees',
  'assignments.return': 'Process asset returns',
  'assignments.transfer': 'Transfer assets between employees',
  'master_data.read': 'View departments, locations and categories',
  'master_data.create': 'Create departments, locations and categories',
  'master_data.update': 'Edit departments, locations and categories',
  'master_data.delete': 'Delete departments, locations and categories',
  'users.read': 'View employees',
  'users.create': 'Create employee accounts',
  'users.update': 'Edit employees, assign roles and change account status',
  'roles.read': 'View roles and permissions',
  'roles.create': 'Create roles',
  'roles.update': 'Edit roles and their permissions',
  'subscriptions.read': 'View subscription plan',
  'subscriptions.update': 'Change subscription plan',
  'maintenance.read': 'View maintenance requests',
  'maintenance.create': 'Raise maintenance requests',
  'maintenance.update': 'Manage and complete maintenance requests',
  'warranties.read': 'View warranty records',
  'warranties.create': 'Add warranty records',
  'warranties.update': 'Update warranty records',
  'notifications.read': 'View own notifications',
  'audit_logs.read': 'View audit logs',
};

export const MODULE_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  assets: 'Assets',
  assignments: 'Assignments',
  master_data: 'Master Data',
  users: 'User Management',
  roles: 'Roles & Permissions',
  subscriptions: 'Subscription',
  maintenance: 'Maintenance',
  warranties: 'Warranties',
  notifications: 'Notifications',
  audit_logs: 'Audit Logs',
};

export const ROLE_RESPONSIBILITIES: Record<string, string> = {
  'SaaS Super Admin':
    'Manages the overall SaaS platform, customer organizations and subscriptions.',
  'Admin / Asset Manager':
    'Manages users, roles, assets, assignments, audit logs and organization settings.',
  'Organization Admin':
    "Manages the organization's users, assets, settings and workflows.",
  'Asset Manager':
    'Manages company assets, asset allocation, transfers and asset records.',
  'Department User':
    'Uses assigned company assets and raises maintenance requests.',
  'Maintenance Technician':
    'Handles maintenance requests and warranty-related responsibilities.',
  Auditor:
    'Reviews authorized organizational records and logs with read-only access.',
};

export const ROLE_ACTIONS: Record<string, string[]> = {
  'SaaS Super Admin': [
    'Manage customer organizations',
    'Manage platform subscriptions',
  ],
  'Admin / Asset Manager': [
    'Manage users, roles and permissions',
    'Create, edit, assign, transfer and retire assets',
    'Manage asset status, assignments, master data, maintenance and warranties',
    'View the dashboard and audit logs',
  ],
  'Organization Admin': [
    'Manage employees, roles and permissions',
    'Manage the organization settings and subscription',
    'Full access to assets, assignments, master data, maintenance, warranties and audit logs',
  ],
  'Asset Manager': [
    'View, create, update and retire assets',
    'Manage asset assignments, transfers and returns',
    'Manage departments, locations and asset categories',
    'Manage maintenance requests and warranties',
    'View employees to assign assets',
  ],
  'Department User': [
    'View own assigned assets and assignment details',
    'Raise and track own maintenance requests',
    'View own notifications',
  ],
  'Maintenance Technician': [
    'View all maintenance requests',
    'Create, update and complete maintenance requests',
    'Manage warranty records',
    'View assets and master data',
  ],
  Auditor: [
    'View assets, assignments, maintenance and warranties',
    'View subscription details',
    'View audit logs',
    'Read-only access to authorized records',
  ],
};

export function permissionLabel(code: string): string {
  return PERMISSION_LABELS[code] ?? code.replace(/[._]/g, ' ');
}

export function moduleLabel(moduleName: string): string {
  return MODULE_LABELS[moduleName] ?? moduleName.replace(/_/g, ' ');
}

export function responsibilitiesFor(roles: { role_name: string; description?: string | null }[]): string[] {
  const out = new Set<string>();
  for (const role of roles) {
    const text = role.description?.trim() || ROLE_RESPONSIBILITIES[role.role_name];
    if (text) out.add(text);
  }
  return [...out];
}

export function actionsFor(
  roles: { role_name: string }[],
  permissionCodes: string[],
): string[] {
  const out = new Set<string>();
  for (const role of roles) {
    const list = ROLE_ACTIONS[role.role_name];
    if (list) list.forEach((text) => out.add(text));
  }
  const hasCustomRole = roles.some((role) => !ROLE_ACTIONS[role.role_name]);
  if (out.size === 0 || hasCustomRole) {
    permissionCodes.forEach((code) => out.add(permissionLabel(code)));
  }
  return [...out];
}
