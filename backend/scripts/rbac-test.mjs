// Role-based access control verification across all demo accounts.
// Usage: node scripts/rbac-test.mjs
const BASE = process.env.API_URL || 'http://127.0.0.1:3001';

let passed = 0;
let failed = 0;
function assert(condition, label, detail) {
  if (condition) {
    passed += 1;
  } else {
    failed += 1;
    console.error(`FAIL: ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400));
  }
}

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }
  return { status: res.status, data };
}

async function login(email, password) {
  return api('/auth/login', {
    method: 'POST',
    body: { tenantCode: 'ASTRIX', email, password },
  });
}

const adminLogin = await login('admin@astrix.local', 'Admin@123');
const managerLogin = await login('priya.manager@astrix.local', 'User@123');
const techLogin = await login('arjun.tech@astrix.local', 'User@123');
const nehaLogin = await login('neha.employee@astrix.local', 'User@123');
const auditorLogin = await login('vikram.auditor@astrix.local', 'User@123');

assert(
  [adminLogin, managerLogin, techLogin, nehaLogin, auditorLogin].every((r) => r.data?.accessToken),
  'all five demo accounts can log in',
);
const admin = adminLogin.data.accessToken;
const manager = managerLogin.data.accessToken;
const tech = techLogin.data.accessToken;
const neha = nehaLogin.data.accessToken;
const auditor = auditorLogin.data.accessToken;

// 1. Employee profile comes from the database.
const nehaMe = await api('/auth/me', { token: neha });
assert(nehaMe.status === 200, 'employee /auth/me works', nehaMe.status);
assert(nehaMe.data?.name === 'Neha Employee', 'employee name is returned', nehaMe.data?.name);
assert(nehaMe.data?.email === 'neha.employee@astrix.local', 'employee email is returned', nehaMe.data?.email);
assert(nehaMe.data?.roles?.includes('Department User'), 'employee role is Department User', nehaMe.data?.roles);
assert(nehaMe.data?.departmentName === 'Information Technology', 'employee department is IT', nehaMe.data?.departmentName);
assert(!!nehaMe.data?.designation, 'employee designation is returned', nehaMe.data?.designation);
for (const code of ['dashboard.read', 'assignments.read', 'maintenance.read', 'maintenance.create', 'notifications.read']) {
  assert(nehaMe.data?.permissions?.includes(code), `employee has ${code}`, nehaMe.data?.permissions);
}
for (const code of ['assets.read', 'master_data.read', 'users.read', 'roles.read', 'roles.create', 'subscriptions.read', 'audit_logs.read', 'warranties.read']) {
  assert(!nehaMe.data?.permissions?.includes(code), `employee does not have ${code}`, nehaMe.data?.permissions);
}

// 2. Employee cannot reach restricted modules or data through the API.
const restrictedGets = [
  '/assets',
  '/master-data/departments',
  '/master-data/locations',
  '/master-data/categories',
  '/users',
  '/roles',
  '/roles/people',
  '/roles/permissions',
  '/tenant-subscriptions',
  '/audit-logs',
  '/warranties',
  '/subscription-plans',
];
for (const path of restrictedGets) {
  const res = await api(path, { token: neha });
  assert(res.status === 403, `employee GET ${path} is 403`, res.status);
}
const restrictedWrites = [
  ['POST', '/assets', { assetName: 'Nope' }],
  ['POST', '/roles', { roleName: 'Nope' }],
  ['POST', '/users', {}],
  ['POST', '/master-data/departments', { departmentCode: 'X', name: 'X' }],
  ['POST', '/assignments', {}],
  ['PUT', '/users/' + nehaMe.data.id, { roleIds: [] }],
];
for (const [method, path, body] of restrictedWrites) {
  const res = await api(path, { method, token: neha, body });
  assert(res.status === 403, `employee ${method} ${path} is 403`, res.status);
}
const nehaAssets = await api('/assets', { token: neha });
assert(!Array.isArray(nehaAssets.data), 'employee does not receive asset list data', nehaAssets.data);

// 3. Employee own records only.
const nehaAssignments = await api('/assignments', { token: neha });
assert(nehaAssignments.status === 200, 'employee lists own assignments', nehaAssignments.status);
assert(
  Array.isArray(nehaAssignments.data) && nehaAssignments.data.every((row) => row.employee_id === nehaMe.data.id),
  'employee assignments contain only her own records',
  nehaAssignments.data?.map((r) => r.employee_id),
);
if (nehaAssignments.data?.length) {
  const ownAsset = await api(`/assignments/${nehaAssignments.data[0].id}/asset`, { token: neha });
  assert(ownAsset.status === 200 && ownAsset.data.asset?.asset_code, 'employee views asset details through own assignment', ownAsset);
}

const nehaMaint = await api('/maintenance', { token: neha });
assert(nehaMaint.status === 200, 'employee lists own maintenance requests', nehaMaint.status);

const nehaDash = await api('/dashboard', { token: neha });
assert(nehaDash.status === 200 && nehaDash.data.scope === 'user', 'employee dashboard is personal scope', nehaDash);
assert(nehaDash.data.profile?.name === 'Neha Employee', 'dashboard profile has employee name', nehaDash.data.profile);
assert(nehaDash.data.profile?.departmentName === 'Information Technology', 'dashboard profile has department', nehaDash.data.profile);
assert(nehaDash.data.profile?.roles?.includes('Department User'), 'dashboard profile has role', nehaDash.data.profile);
assert(!nehaDash.data.subscription, 'employee dashboard hides subscription data', nehaDash.data.subscription);
assert(!nehaDash.data.assetsByStatus && !nehaDash.data.recentAudit, 'employee dashboard has no org-wide data', Object.keys(nehaDash.data));
assert(typeof nehaDash.data.usage?.asset_count === 'undefined', 'employee dashboard has no organization asset count', nehaDash.data.usage);

const nehaNotifs = await api('/notifications', { token: neha });
assert(nehaNotifs.status === 200, 'employee reads own notifications', nehaNotifs.status);

// Cross-employee assignment asset must be forbidden.
const allAssignments = await api('/assignments', { token: manager });
if (allAssignments.status === 200) {
  const other = allAssignments.data.find((row) => row.employee_id !== nehaMe.data.id);
  if (other) {
    const forbidden = await api(`/assignments/${other.id}/asset`, { token: neha });
    assert(forbidden.status === 403, 'employee cannot view another employee assignment asset (403)', forbidden.status);
  }
}

// 4. Organization Admin: roles and permissions management only.
assert((await api('/roles', { token: admin })).status === 200, 'admin lists roles');
assert((await api('/roles/permissions', { token: admin })).status === 200, 'admin lists permissions');
const people = await api('/roles/people', { token: admin });
assert(people.status === 200 && Array.isArray(people.data), 'admin lists people with access', people.status);
const nehaPerson = people.data?.find((p) => p.email === 'neha.employee@astrix.local');
assert(!!nehaPerson, 'people list contains Neha', people.data?.length);
assert(nehaPerson?.department_name === 'Information Technology', 'people list shows department', nehaPerson);
assert(!!nehaPerson?.designation, 'people list shows designation', nehaPerson);
assert(
  nehaPerson?.roles?.some((r) => r.role_name === 'Department User') &&
    nehaPerson?.roles?.some((r) => (r.description ?? '').length > 0),
  'people list shows role and responsibilities',
  nehaPerson?.roles,
);
assert(
  Array.isArray(nehaPerson?.permissions) && nehaPerson.permissions.includes('assignments.read'),
  'people list shows permissions',
  nehaPerson?.permissions,
);
const rolesAdmin = await api('/roles', { token: admin });
const roleNames = (rolesAdmin.data ?? []).map((r) => r.role_name);
assert(
  ['Admin / Asset Manager', 'Department User', 'Maintenance Technician', 'Auditor'].every((n) => roleNames.includes(n)),
  'four organization roles exist',
  roleNames,
);
assert(!roleNames.includes('Organization Admin'), 'Organization Admin is combined into Admin / Asset Manager', roleNames);
assert(!roleNames.includes('Asset Manager'), 'Asset Manager is combined into Admin / Asset Manager', roleNames);
assert(!roleNames.includes('SaaS Super Admin'), 'SaaS Super Admin is not an organization role', roleNames);
assert(adminLogin.data?.user?.roles?.includes('Admin / Asset Manager'), 'existing admin account has the combined role', adminLogin.data?.user?.roles);
assert(managerLogin.data?.user?.roles?.includes('Admin / Asset Manager'), 'existing manager account has the combined role', managerLogin.data?.user?.roles);
const combinedRole = rolesAdmin.data.find((r) => r.role_name === 'Admin / Asset Manager');
for (const code of ['users.create', 'users.update', 'assets.create', 'assets.update', 'assignments.create', 'assignments.transfer', 'dashboard.read', 'audit_logs.read']) {
  assert(
    combinedRole?.permissions?.some((p) => p.permission_code === code),
    `combined role has ${code}`,
    combinedRole?.permissions?.map((p) => p.permission_code),
  );
}
const roleCreateByManager = await api('/roles', { method: 'POST', token: manager, body: {} });
assert(roleCreateByManager.status === 400, 'combined role can access role management (validation error 400)', roleCreateByManager.status);

// 5. Combined Admin / Asset Manager (Priya account): admin and asset operations.
assert((await api('/assets', { token: manager })).status === 200, 'combined role lists assets');
assert((await api('/users', { token: manager })).status === 200, 'combined role lists users');
assert((await api('/roles', { token: manager })).status === 200, 'combined role lists roles');
assert((await api('/roles/people', { token: manager })).status === 200, 'combined role views people permissions');
assert((await api('/audit-logs', { token: manager })).status === 200, 'combined role reads audit logs');
assert((await api('/tenant-subscriptions', { token: manager })).status === 200, 'combined role reads subscriptions');
const managerDash = await api('/dashboard', { token: manager });
assert(managerDash.status === 200, 'combined role dashboard works', managerDash.status);
assert(managerDash.data.scope === 'admin', 'combined role dashboard is admin scope', managerDash.data.scope);
assert(Array.isArray(managerDash.data.recentAudit), 'combined role dashboard shows recent activities', Object.keys(managerDash.data));
assert(Array.isArray(managerDash.data.recentAssignments), 'combined role dashboard shows asset assignments', Object.keys(managerDash.data));
const managerCreateUser = await api('/users', { method: 'POST', token: manager, body: {} });
assert(managerCreateUser.status === 400, 'combined role has user creation access (validation error 400)', managerCreateUser.status);

// 6. Maintenance Technician.
assert((await api('/maintenance', { token: tech })).status === 200, 'technician lists maintenance');
assert((await api('/warranties', { token: tech })).status === 200, 'technician lists warranties');
assert((await api('/roles', { token: tech })).status === 403, 'technician cannot access roles (403)');
assert((await api('/roles/people', { token: tech })).status === 403, 'technician cannot view people permissions (403)');
assert((await api('/users', { token: tech })).status === 403, 'technician cannot list users (403)');
assert((await api('/audit-logs', { token: tech })).status === 403, 'technician cannot read audit logs (403)');
assert((await api('/tenant-subscriptions', { token: tech })).status === 403, 'technician cannot read subscriptions (403)');
assert((await api('/assets', { token: tech })).status === 200, 'technician can view assets');

// 7. Auditor: read-only.
assert((await api('/audit-logs', { token: auditor })).status === 200, 'auditor reads audit logs');
assert((await api('/assets', { token: auditor })).status === 200, 'auditor reads assets');
assert((await api('/roles', { token: auditor })).status === 403, 'auditor cannot access roles (403)');
assert((await api('/roles/people', { token: auditor })).status === 403, 'auditor cannot view people permissions (403)');
assert((await api('/users', { token: auditor })).status === 403, 'auditor cannot list users (403)');
assert((await api('/assets', { method: 'POST', token: auditor, body: { assetName: 'X' } })).status === 403, 'auditor cannot create assets (403)');
assert((await api('/assignments', { method: 'POST', token: auditor, body: {} })).status === 403, 'auditor cannot assign assets (403)');
assert((await api('/maintenance', { method: 'POST', token: auditor, body: {} })).status === 403, 'auditor cannot raise maintenance (403)');

// 8. Role assignment changes take effect at once and can be revoked.
const suffix = Date.now();
const tempEmail = `rbac.user.${suffix}@astrix.local`;
const deptRole = rolesAdmin.data.find((r) => r.role_name === 'Department User');
const auditorRole = rolesAdmin.data.find((r) => r.role_name === 'Auditor');
const created = await api('/users', {
  method: 'POST',
  token: admin,
  body: {
    employeeId: `RBAC-${suffix}`,
    name: 'RBAC Temp User',
    email: tempEmail,
    password: 'Temp@123',
    designation: 'Temporary Tester',
    roleIds: [deptRole.id],
  },
});
assert(created.status === 201 && created.data.user?.id, 'admin creates employee with Department User role', created);
const tempId = created.data?.user?.id;
const tempLogin = await login(tempEmail, 'Temp@123');
assert(!!tempLogin.data?.accessToken, 'new employee can log in');
const tempToken = tempLogin.data?.accessToken;
assert((await api('/assets', { token: tempToken })).status === 403, 'new Department User cannot read assets (403)');

const changeToAuditor = await api(`/users/${tempId}`, {
  method: 'PUT',
  token: admin,
  body: { roleIds: [auditorRole.id] },
});
assert(changeToAuditor.status === 200, 'admin changes employee role to Auditor', changeToAuditor.status);
const tempAuditor = await api('/audit-logs', { token: tempToken });
assert(tempAuditor.status === 200, 'new role takes effect without new login (auditor reads audit logs)', tempAuditor.status);
const tempMe = await api('/auth/me', { token: tempToken });
assert(tempMe.data?.roles?.includes('Auditor'), 'role assignment is stored in database', tempMe.data?.roles);

const revoke = await api(`/users/${tempId}`, {
  method: 'PUT',
  token: admin,
  body: { roleIds: [] },
});
assert(revoke.status === 200, 'admin revokes all roles', revoke.status);
assert((await api('/audit-logs', { token: tempToken })).status === 403, 'revoked employee loses access (403)');
assert((await api('/dashboard', { token: tempToken })).status === 403, 'revoked employee cannot open dashboard (403)');

// Last active Admin / Asset Manager cannot be removed.
const usersListForAdminTest = (await api('/users', { token: admin })).data;
const adminUser = usersListForAdminTest.find((u) => u.email === 'admin@astrix.local');
const priyaUser = usersListForAdminTest.find((u) => u.email === 'priya.manager@astrix.local');
const demotePriya = await api(`/users/${priyaUser.id}`, {
  method: 'PUT',
  token: admin,
  body: { roleIds: [deptRole.id] },
});
assert(demotePriya.status === 200, 'admin can change another combined-role user to Department User', demotePriya.status);
const removeLastAdmin = await api(`/users/${adminUser.id}`, {
  method: 'PUT',
  token: admin,
  body: { roleIds: [deptRole.id] },
});
assert(removeLastAdmin.status === 400, 'last Admin / Asset Manager cannot be demoted', removeLastAdmin.status);
const restorePriya = await api(`/users/${priyaUser.id}`, {
  method: 'PUT',
  token: admin,
  body: { roleIds: [combinedRole.id] },
});
assert(restorePriya.status === 200, 'admin restores Priya to Admin / Asset Manager', restorePriya.status);

const cleanup = await api(`/users/${tempId}`, {
  method: 'PUT',
  token: admin,
  body: { status: 'inactive' },
});
assert(cleanup.status === 200, 'temporary RBAC user deactivated', cleanup.status);

console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
