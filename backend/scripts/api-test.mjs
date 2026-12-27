// End-to-end API smoke test against a running backend and seeded database.
// Usage: node scripts/api-test.mjs
const BASE = process.env.API_URL || 'http://127.0.0.1:3001';

let passed = 0;
let failed = 0;

function assert(condition, label, extra) {
  if (condition) {
    passed += 1;
    console.log(`PASS ${label}`);
  } else {
    failed += 1;
    console.error(`FAIL ${label}`, extra !== undefined ? JSON.stringify(extra) : '');
  }
}

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function login(tenantCode, email, password) {
  const res = await api('/auth/login', {
    method: 'POST',
    body: { tenantCode, email, password },
  });
  return res;
}

const suffix = Date.now().toString().slice(-5);

// 1. Auth
const adminLogin = await login('ASTRIX', 'admin@astrix.local', 'Admin@123');
assert(adminLogin.status === 201 || adminLogin.status === 200, 'admin can log in', adminLogin);
assert(adminLogin.data?.user?.permissions?.includes('users.create'), 'login returns permissions');
const admin = adminLogin.data.accessToken;

const badLogin = await login('ASTRIX', 'admin@astrix.local', 'wrong-password');
assert(badLogin.status === 401, 'wrong password is rejected', badLogin.status);

const managerLogin = await login('ASTRIX', 'priya.manager@astrix.local', 'User@123');
const techLogin = await login('ASTRIX', 'arjun.tech@astrix.local', 'User@123');
const userLogin = await login('ASTRIX', 'neha.employee@astrix.local', 'User@123');
const auditorLogin = await login('ASTRIX', 'vikram.auditor@astrix.local', 'User@123');
assert(
  [managerLogin, techLogin, userLogin, auditorLogin].every((r) => r.data?.accessToken),
  'four regular users can log in',
);
const manager = managerLogin.data.accessToken;
const tech = techLogin.data.accessToken;
const employee = userLogin.data.accessToken;
const auditor = auditorLogin.data.accessToken;

const me = await api('/auth/me', { token: userLogin.data.accessToken });
assert(me.status === 200 && me.data.roles.includes('Department User'), '/auth/me returns roles', me);

// 2. RBAC enforcement
assert((await api('/assets')).status === 401, 'assets requires authentication');
const employeeCreateAsset = await api('/assets', {
  method: 'POST',
  token: employee,
  body: { assetName: 'Forbidden Asset' },
});
assert(employeeCreateAsset.status === 403, 'employee cannot create assets (403)', employeeCreateAsset);
const employeeAudit = await api('/audit-logs', { token: employee });
assert(employeeAudit.status === 403, 'employee cannot read audit logs (403)', employeeAudit.status);
const employeeUsers = await api('/users', { token: employee });
assert(employeeUsers.status === 403, 'employee cannot list users (403)', employeeUsers.status);
const managerUsers = await api('/users', { token: manager });
assert(managerUsers.status === 200, 'combined admin role can list users', managerUsers.status);
const managerCreateUser = await api('/users', { method: 'POST', token: manager, body: {} });
assert(managerCreateUser.status === 400, 'combined admin role has user create access (validation error 400)', managerCreateUser.status);
const managerRoles = await api('/roles', { token: manager });
assert(managerRoles.status === 200, 'combined admin role can list roles', managerRoles.status);
const managerAudit = await api('/audit-logs', { token: manager });
assert(managerAudit.status === 200, 'combined admin role can read audit logs', managerAudit.status);
const auditorAudit = await api('/audit-logs', { token: auditor });
assert(auditorAudit.status === 200, 'auditor can read audit logs', auditorAudit.status);
const auditorCreateAsset = await api('/assets', { method: 'POST', token: auditor, body: { assetName: 'X' } });
assert(auditorCreateAsset.status === 403, 'auditor cannot create assets (403)', auditorCreateAsset.status);
const techSubs = await api('/tenant-subscriptions', { token: tech });
assert(techSubs.status === 403, 'technician cannot read subscriptions (403)', techSubs.status);

// 3. Subscriptions
const plans = await api('/subscription-plans', { token: admin });
assert(plans.status === 200 && plans.data.length >= 3, 'three subscription plans exist', plans.data?.length);
const planNames = plans.data.map((p) => p.plan_name);
assert(
  ['Starter', 'Professional', 'Enterprise'].every((n) => planNames.includes(n)),
  'Starter, Professional and Enterprise plans are seeded',
  planNames,
);
const subs = await api('/tenant-subscriptions', { token: admin });
assert(subs.status === 200 && subs.data.length >= 1, 'organization has a subscription', subs.data?.length);
const activeSub = subs.data.find((s) => s.status === 'active');
const starter = plans.data.find((p) => p.plan_name === 'Starter');
const professional = plans.data.find((p) => p.plan_name === 'Professional');
const downgrade = await api(`/tenant-subscriptions/${activeSub.id}`, {
  method: 'PUT',
  token: admin,
  body: { planId: starter.id },
});
assert(downgrade.status === 200 && downgrade.data.subscription.plan_id === starter.id, 'admin can change plan to Starter', downgrade);
const restore = await api(`/tenant-subscriptions/${activeSub.id}`, {
  method: 'PUT',
  token: admin,
  body: { planId: professional.id },
});
assert(restore.status === 200 && restore.data.subscription.plan_id === professional.id, 'admin can restore Professional plan', restore);
const employeeChangePlan = await api(`/tenant-subscriptions/${activeSub.id}`, {
  method: 'PUT',
  token: employee,
  body: { planId: starter.id },
});
assert(employeeChangePlan.status === 403, 'employee cannot change subscription (403)', employeeChangePlan.status);

// 4. Master data
const dept = await api('/master-data/departments', {
  method: 'POST',
  token: admin,
  body: { departmentCode: `D${suffix}`, name: `Test Department ${suffix}` },
});
assert(dept.status === 201 && dept.data.department?.id, 'create department', dept);
const loc = await api('/master-data/locations', {
  method: 'POST',
  token: admin,
  body: { locationCode: `L${suffix}`, name: `Test Location ${suffix}`, country: 'India' },
});
assert(loc.status === 201 && loc.data.location?.id, 'create location', loc);
const cat = await api('/master-data/categories', {
  method: 'POST',
  token: manager,
  body: { categoryName: `Test Category ${suffix}` },
});
assert(cat.status === 201 && cat.data.category?.id, 'create asset category', cat);
const deptUpd = await api(`/master-data/departments/${dept.data.department.id}`, {
  method: 'PUT',
  token: admin,
  body: { name: `Test Department Updated ${suffix}` },
});
assert(deptUpd.status === 200 && deptUpd.data.department.name.includes('Updated'), 'update department', deptUpd);
const cats = await api('/master-data/categories', { token: employee });
assert(cats.status === 403, 'employee cannot read master data (403)', cats.status);
const employeeCreateDept = await api('/master-data/departments', {
  method: 'POST',
  token: employee,
  body: { departmentCode: 'NOPE', name: 'Nope' },
});
assert(employeeCreateDept.status === 403, 'employee cannot create department (403)', employeeCreateDept.status);

// 5. Users
const rolesRes = await api('/roles', { token: admin });
const roleNames = rolesRes.data.map((r) => r.role_name);
assert(
  rolesRes.status === 200 &&
    ['Admin / Asset Manager', 'Maintenance Technician', 'Department User', 'Auditor'].every((n) =>
      roleNames.includes(n),
    ),
  'four organization roles exist',
  roleNames,
);
assert(
  !roleNames.includes('Organization Admin') && !roleNames.includes('Asset Manager'),
  'legacy admin roles are combined',
  roleNames,
);
const deptUserRole = rolesRes.data.find((r) => r.role_name === 'Department User');
const combinedRole = rolesRes.data.find((r) => r.role_name === 'Admin / Asset Manager');
assert(
  combinedRole?.permissions?.some((p) => p.permission_code === 'users.create') &&
    combinedRole?.permissions?.some((p) => p.permission_code === 'audit_logs.read'),
  'combined role has user management and audit access',
  combinedRole?.permissions,
);
const allUsersForForm = await api('/users', { token: admin });
const managerRecord = allUsersForForm.data.find((u) => u.email === 'admin@astrix.local');
const newUserEmail = `test.user.${suffix}@astrix.local`;
const newUsername = `test.user.${suffix}`;
const createdUser = await api('/users', {
  method: 'POST',
  token: admin,
  body: {
    employeeId: `EMP-${suffix}`,
    name: `Test User ${suffix}`,
    email: newUserEmail,
    username: newUsername,
    password: 'Temp@123',
    confirmPassword: 'Temp@123',
    phone: '+91 90000 00000',
    dateOfBirth: '1995-05-10',
    profilePhoto: 'https://example.com/photo.png',
    gender: 'Female',
    designation: 'QA Analyst',
    departmentId: dept.data.department.id,
    locationId: loc.data.location.id,
    employeeType: 'Full-time',
    employmentStatus: 'Active',
    joiningDate: '2024-01-15',
    reportingManagerId: managerRecord.id,
    status: 'active',
    mustChangePassword: true,
    accountExpiryDate: '2099-12-31',
    roleIds: [deptUserRole.id],
  },
});
assert(createdUser.status === 201 && createdUser.data.user?.id, 'admin creates a detailed user profile', createdUser);
const newUserId = createdUser.data.user.id;
assert(createdUser.data.user.phone === '+91 90000 00000', 'user phone number is saved', createdUser.data.user.phone);
assert(createdUser.data.user.username === newUsername, 'username is saved', createdUser.data.user.username);
assert(createdUser.data.user.employee_type === 'Full-time', 'employee type is saved', createdUser.data.user.employee_type);
assert(createdUser.data.user.must_change_password === true, 'password change required flag is saved', createdUser.data.user.must_change_password);
assert(
  String(createdUser.data.user.account_expiry_date).startsWith('2099-12-31'),
  'account expiry date is saved',
  createdUser.data.user.account_expiry_date,
);
const detailUser = await api(`/users/${newUserId}`, { token: admin });
assert(
  detailUser.status === 200 &&
    detailUser.data.designation === 'QA Analyst' &&
    detailUser.data.employee_type === 'Full-time' &&
    detailUser.data.reporting_manager_id === managerRecord.id &&
    Array.isArray(detailUser.data.assignedAssets) &&
    Array.isArray(detailUser.data.allocationHistory),
  'user profile detail returns employment and asset information',
  detailUser,
);
assert(createdUser.data.user.roles.some((r) => r.role_name === 'Department User'), 'created user has selected role', createdUser.data.user.roles);
const newUserLogin = await login('ASTRIX', newUserEmail, 'Temp@123');
assert(newUserLogin.status === 201 || newUserLogin.status === 200, 'new user can log in', newUserLogin.status);
const usernameLogin = await login('ASTRIX', newUsername, 'Temp@123');
assert(usernameLogin.status === 201 || usernameLogin.status === 200, 'new user can log in with username', usernameLogin.status);

const duplicateEmail = await api('/users', {
  method: 'POST',
  token: admin,
  body: {
    employeeId: `EMP-DUP-${suffix}`,
    name: 'Duplicate Email',
    email: newUserEmail,
    password: 'Temp@123',
    roleIds: [deptUserRole.id],
  },
});
assert(duplicateEmail.status === 400, 'duplicate email is rejected', duplicateEmail);
const duplicateEmployeeId = await api('/users', {
  method: 'POST',
  token: admin,
  body: {
    employeeId: `EMP-${suffix}`,
    name: 'Duplicate Employee ID',
    email: `dup.emp.${suffix}@astrix.local`,
    password: 'Temp@123',
    roleIds: [deptUserRole.id],
  },
});
assert(duplicateEmployeeId.status === 400, 'duplicate employee ID is rejected', duplicateEmployeeId);
const autoIdUser = await api('/users', {
  method: 'POST',
  token: admin,
  body: {
    name: `Auto ID User ${suffix}`,
    email: `auto.id.${suffix}@astrix.local`,
    password: 'Temp@123',
    roleIds: [deptUserRole.id],
  },
});
assert(autoIdUser.status === 201 && /^EMP-\d{4,}$/.test(autoIdUser.data.user.employee_id), 'employee ID is generated when left blank', autoIdUser.data?.user?.employee_id);
const autoIdUserId = autoIdUser.data?.user?.id;
if (autoIdUserId) {
  await api(`/users/${autoIdUserId}`, { method: 'PUT', token: admin, body: { status: 'inactive' } });
}

const updatedUser = await api(`/users/${newUserId}`, {
  method: 'PUT',
  token: admin,
  body: { name: `Test User Edited ${suffix}`, tenantId: 'ignored', roleIds: [deptUserRole.id] },
});
assert(updatedUser.status === 200 && updatedUser.data.user.name.includes('Edited'), 'admin edits user', updatedUser);

const reset = await api(`/users/${newUserId}/reset-password`, {
  method: 'POST',
  token: admin,
  body: { password: 'NewPass@123' },
});
assert(reset.status === 201 || reset.status === 200, 'admin resets user password', reset);
const relogin = await login('ASTRIX', newUserEmail, 'NewPass@123');
assert(relogin.status === 201 || relogin.status === 200, 'user logs in with reset password', relogin.status);

const deactivate = await api(`/users/${newUserId}`, {
  method: 'PUT',
  token: admin,
  body: { status: 'inactive' },
});
assert(deactivate.status === 200 && deactivate.data.user.status === 'inactive', 'admin deactivates user', deactivate);
const deactivatedLogin = await login('ASTRIX', newUserEmail, 'NewPass@123');
assert(deactivatedLogin.status === 401, 'deactivated user cannot log in', deactivatedLogin.status);
const deactivatedToken = await api('/assets', { token: relogin.data.accessToken });
assert(deactivatedToken.status === 401, 'deactivated user token is rejected', deactivatedToken.status);
const reactivate = await api(`/users/${newUserId}`, {
  method: 'PUT',
  token: admin,
  body: { status: 'active' },
});
assert(reactivate.status === 200 && reactivate.data.user.status === 'active', 'admin reactivates user', reactivate);

// 6. Assets
const asset1 = await api('/assets', {
  method: 'POST',
  token: manager,
  body: {
    assetName: `Dell Laptop ${suffix}`,
    categoryId: cat.data.category.id,
    serialNumber: `SN-${suffix}-1`,
    model: 'Latitude 7450',
    purchaseCost: 90000,
    currency: 'INR',
  },
});
assert(asset1.status === 201 && /^AST-\d{6}$/.test(asset1.data.assetCode), 'asset created with auto ID', asset1);
const asset2 = await api('/assets', {
  method: 'POST',
  token: manager,
  body: { assetName: `HP Monitor ${suffix}`, categoryId: cat.data.category.id },
});
assert(asset2.status === 201 && asset2.data.assetCode !== asset1.data.assetCode, 'second asset gets a unique ID', asset2.data?.assetCode);
const assetId = asset1.data.asset.id;
const assetUpdate = await api(`/assets/${assetId}`, {
  method: 'PUT',
  token: manager,
  body: { assetName: `Dell Laptop Updated ${suffix}`, description: 'Updated description' },
});
assert(assetUpdate.status === 200 && assetUpdate.data.asset.asset_name.includes('Updated'), 'update asset', assetUpdate);
const assetList = await api(`/assets?search=${encodeURIComponent(suffix)}`, { token: employee });
assert(assetList.status === 403, 'employee cannot list organization assets (403)', assetList.status);

// 7. Assignments: assign, transfer, return
const users = await api('/users', { token: admin });
const neha = users.data.find((u) => u.email === 'neha.employee@astrix.local');
const arjun = users.data.find((u) => u.email === 'arjun.tech@astrix.local');

const assign = await api('/assignments', {
  method: 'POST',
  token: manager,
  body: {
    assetId,
    employeeId: neha.id,
    expectedReturnDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    conditionAtAllocation: 'New',
  },
});
assert(assign.status === 201 && assign.data.assignment.status === 'Active', 'assign asset to employee', assign);
assert(/^ASN-\d{6}$/.test(assign.data.allocationNumber), 'allocation number generated', assign.data.allocationNumber);
const assignmentId = assign.data.assignment.id;

const ownAsset = await api(`/assignments/${assignmentId}/asset`, { token: employee });
assert(
  ownAsset.status === 200 && ownAsset.data.asset?.asset_code === asset1.data.assetCode,
  'employee views assigned asset details via assignment',
  ownAsset,
);

// Employee raises maintenance for their own assigned asset (allowed).
const maint = await api('/maintenance', {
  method: 'POST',
  token: employee,
  body: {
    assetId,
    maintenanceType: 'Corrective',
    issueDescription: 'Screen flickers',
    assignedTechnician: arjun.id,
  },
});
assert(maint.status === 201 && maint.data.maintenance.status === 'Open', 'employee raises maintenance request for own asset', maint);
const maintId = maint.data.maintenance.id;
const maintForOtherAsset = await api('/maintenance', {
  method: 'POST',
  token: employee,
  body: {
    assetId: asset2.data.asset.id,
    maintenanceType: 'Corrective',
    issueDescription: 'Not my asset',
  },
});
assert(maintForOtherAsset.status === 403, 'employee cannot raise maintenance for an asset not assigned to them (403)', maintForOtherAsset.status);

const duplicateAssign = await api('/assignments', {
  method: 'POST',
  token: manager,
  body: { assetId, employeeId: arjun.id },
});
assert(duplicateAssign.status === 400, 'cannot assign an already assigned asset', duplicateAssign.status);

const employeeAssignments = await api('/assignments', { token: employee });
assert(
  employeeAssignments.status === 200 &&
    employeeAssignments.data.length >= 1 &&
    employeeAssignments.data.every((row) => row.employee_id === neha.id),
  'employee sees only own assignments',
  employeeAssignments.data?.map((r) => r.employee_id),
);

const transfer = await api(`/assignments/${assignmentId}/transfer`, {
  method: 'POST',
  token: manager,
  body: { toEmployeeId: arjun.id, reason: 'Project change' },
});
assert(transfer.status === 201 && transfer.data.assignment.status === 'Active', 'transfer asset to another employee', transfer);
assert(transfer.data.assignment.transferred_from_assignment_id === assignmentId, 'transfer links old assignment', transfer.data.assignment);
const newAssignmentId = transfer.data.assignment.id;

const returnRes = await api(`/assignments/${newAssignmentId}/return`, {
  method: 'POST',
  token: manager,
  body: { condition: 'Good', remarks: 'Returned after project' },
});
assert(returnRes.status === 201 && returnRes.data.assignment.status === 'Returned', 'return asset', returnRes);
const assetAfterReturn = await api(`/assets/${assetId}`, { token: manager });
assert(assetAfterReturn.data.status === 'available', 'asset becomes available after return', assetAfterReturn.data.status);
assert(assetAfterReturn.data.assignmentHistory.length === 2, 'asset keeps assignment history', assetAfterReturn.data.assignmentHistory.length);

// 8. Maintenance and warranty
const maintUpdate = await api(`/maintenance/${maintId}`, {
  method: 'PUT',
  token: tech,
  body: { status: 'In Progress', maintenanceCost: 1500 },
});
assert(maintUpdate.status === 200 && maintUpdate.data.maintenance.status === 'In Progress', 'technician starts maintenance', maintUpdate);
const maintComplete = await api(`/maintenance/${maintId}`, {
  method: 'PUT',
  token: tech,
  body: { status: 'Completed', serviceReport: 'Replaced cable', maintenanceCost: 1800 },
});
assert(maintComplete.status === 200 && maintComplete.data.maintenance.status === 'Completed', 'technician completes maintenance', maintComplete);
const employeeMaintUpdate = await api(`/maintenance/${maintId}`, {
  method: 'PUT',
  token: employee,
  body: { status: 'Completed' },
});
assert(employeeMaintUpdate.status === 403, 'employee cannot update maintenance (403)', employeeMaintUpdate.status);

const warranty = await api('/warranties', {
  method: 'POST',
  token: tech,
  body: {
    assetId,
    warrantyProvider: 'Dell India',
    warrantyStartDate: new Date().toISOString().slice(0, 10),
    warrantyEndDate: new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10),
    warrantyTerms: '3 year onsite',
  },
});
assert(warranty.status === 201, 'record warranty', warranty);
const warrantyList = await api('/warranties', { token: tech });
assert(warrantyList.status === 200 && warrantyList.data.length >= 1, 'list warranties', warrantyList.data?.length);
const warrantyUpdate = await api(`/warranties/${warranty.data.warranty.id}`, {
  method: 'PUT',
  token: tech,
  body: { warrantyProvider: 'Dell India Pvt Ltd' },
});
assert(warrantyUpdate.status === 200 && warrantyUpdate.data.warranty.warranty_provider.includes('Pvt'), 'update warranty', warrantyUpdate);

// 9. Notifications
const notifs = await api('/notifications', { token: employee });
assert(notifs.status === 200 && notifs.data.notifications.length >= 1, 'employee receives notifications', notifs.data);
const firstUnread = notifs.data.notifications.find((n) => n.status !== 'read');
if (firstUnread) {
  const markRead = await api(`/notifications/${firstUnread.id}/read`, { method: 'PATCH', token: employee });
  assert(markRead.status === 200 && markRead.data.notification.status === 'read', 'mark notification as read', markRead);
}
const readAll = await api('/notifications/read-all', { method: 'POST', token: employee });
assert(readAll.status === 201 || readAll.status === 200, 'mark all notifications as read', readAll);

// 10. Audit logs
const audits = await api('/audit-logs', { token: auditor });
assert(audits.status === 200 && audits.data.length > 5, 'audit logs record actions', audits.data?.length);
const modules = new Set(audits.data.map((a) => a.module));
assert(
  ['users', 'assets', 'assignments', 'maintenance', 'warranties', 'subscriptions', 'master_data'].every((m) => modules.has(m)),
  'audit logs cover all changed modules',
  [...modules],
);

// 11. Dashboards
const adminDash = await api('/dashboard', { token: admin });
assert(adminDash.status === 200 && adminDash.data.scope === 'admin', 'admin dashboard scope', adminDash);
assert(Array.isArray(adminDash.data.assetsByStatus) && adminDash.data.usage.asset_count >= 3, 'admin dashboard has aggregate data', adminDash.data.usage);
assert(Array.isArray(adminDash.data.recentAssignments), 'admin dashboard has asset assignment information', adminDash.data);
assert(Array.isArray(adminDash.data.recentAudit), 'admin dashboard has recent asset activities', adminDash.data);
const userDash = await api('/dashboard', { token: employee });
assert(userDash.status === 200 && userDash.data.scope === 'user', 'user dashboard scope', userDash.status);
assert(Array.isArray(userDash.data.myAssignments), 'user dashboard has personal assignments', userDash.data);

// 12. Organization and role updates
const orgs = await api('/organizations', { token: admin });
assert(orgs.status === 200 && orgs.data.length === 1 && orgs.data[0].tenant_code === 'ASTRIX', 'organization returns own tenant only', orgs.data?.length);
const orgUpdate = await api(`/organizations/${orgs.data[0].id}`, {
  method: 'PUT',
  token: admin,
  body: { industry: 'Information Technology' },
});
assert(orgUpdate.status === 200, 'admin updates own organization', orgUpdate.status);

const newRole = await api('/roles', {
  method: 'POST',
  token: admin,
  body: { roleName: `Test Role ${suffix}`, description: 'Temporary role', permissionIds: [] },
});
assert(newRole.status === 201 && newRole.data.role?.id, 'admin creates role', newRole);
const permissionsCatalog = await api('/roles/permissions', { token: admin });
assert(permissionsCatalog.status === 200 && permissionsCatalog.data.length >= 25, 'permission catalog exists', permissionsCatalog.data?.length);
const assetReadPerm = permissionsCatalog.data.find((p) => p.permission_code === 'assets.read');
const roleUpdate = await api(`/roles/${newRole.data.role.id}`, {
  method: 'PUT',
  token: admin,
  body: { permissionIds: [assetReadPerm.id] },
});
assert(roleUpdate.status === 200 && roleUpdate.data.role.permissions.length === 1, 'admin assigns permissions to role', roleUpdate);

// Cleanup temp master data (not referenced by users)
const delCatInUse = await api(`/master-data/categories/${cat.data.category.id}`, { method: 'DELETE', token: admin });
assert(delCatInUse.status === 400, 'cannot delete category still used by an asset', delCatInUse.status);
const delLoc = await api(`/master-data/locations/${loc.data.location.id}`, { method: 'DELETE', token: admin });
assert(delLoc.status === 400, 'cannot delete location still used by user', delLoc.status);
const retire2 = await api(`/assets/${asset2.data.asset.id}`, { method: 'DELETE', token: admin });
assert(retire2.status === 200, 'retire second asset', retire2.status);
const tempCat = await api('/master-data/categories', {
  method: 'POST',
  token: admin,
  body: { categoryName: `Temp Category ${suffix}` },
});
assert(tempCat.status === 201, 'create temporary unused category', tempCat.status);
const delCat = await api(`/master-data/categories/${tempCat.data.category.id}`, { method: 'DELETE', token: admin });
assert(delCat.status === 200, 'delete unused category', delCat.status);
const retire = await api(`/assets/${assetId}`, { method: 'DELETE', token: admin });
assert(retire.status === 200 && retire.data.asset.status === 'retired', 'retire asset without active assignment', retire);

console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
