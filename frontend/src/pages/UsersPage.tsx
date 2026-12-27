import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { api, formatDate, formatDateTime } from '../lib/api';
import * as T from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { moduleLabel, permissionLabel } from '../lib/access';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Loading,
  Modal,
  PageHeader,
} from '../components/ui';

const SELECTABLE_ROLES = [
  'Admin / Asset Manager',
  'Department User',
  'Maintenance Technician',
  'Auditor',
];

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

interface UserFormState {
  employeeId: string;
  name: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  profilePhoto: string;
  gender: string;
  designation: string;
  departmentId: string;
  employeeType: string;
  joiningDate: string;
  reportingManagerId: string;
  locationId: string;
  employmentStatus: string;
  username: string;
  password: string;
  confirmPassword: string;
  status: string;
  mustChangePassword: boolean;
  accountExpiryDate: string;
  roleId: string;
  permissionIds: string[];
}

const EMPTY_FORM: UserFormState = {
  employeeId: '',
  name: '',
  email: '',
  phone: '',
  dateOfBirth: '',
  profilePhoto: '',
  gender: '',
  designation: '',
  departmentId: '',
  employeeType: '',
  joiningDate: '',
  reportingManagerId: '',
  locationId: '',
  employmentStatus: 'Active',
  username: '',
  password: '',
  confirmPassword: '',
  status: 'active',
  mustChangePassword: false,
  accountExpiryDate: '',
  roleId: '',
  permissionIds: [],
};

function dateInput(value?: string | null): string {
  if (!value) return '';
  return String(value).slice(0, 10);
}

function SectionCard({
  letter,
  title,
  description,
  children,
}: {
  letter: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="!p-0">
      <div className="border-b border-slate-200 px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
            {letter}
          </span>
          <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
        </div>
        {description && <p className="mt-1 text-xs text-slate-500">{description}</p>}
      </div>
      <div className="p-5">{children}</div>
    </Card>
  );
}

export default function UsersPage() {
  const { can, user: me } = useAuth();
  const [users, setUsers] = useState<T.User[]>([]);
  const [departments, setDepartments] = useState<T.Department[]>([]);
  const [locations, setLocations] = useState<T.LocationItem[]>([]);
  const [roles, setRoles] = useState<T.Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');

  const [view, setView] = useState<'list' | 'form'>('list');
  const [editingUser, setEditingUser] = useState<T.User | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [formLoading, setFormLoading] = useState(false);

  const [passwordModal, setPasswordModal] = useState<T.User | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const load = useCallback(async () => {
    try {
      const requests: Promise<any>[] = [
        api<T.User[]>('/users'),
        api<T.Department[]>('/master-data/departments'),
        api<T.LocationItem[]>('/master-data/locations'),
      ];
      if (can('roles.read')) requests.push(api<T.Role[]>('/roles'));
      const [u, d, l, r] = await Promise.all(requests);
      setUsers(u);
      setDepartments(d);
      setLocations(l);
      if (r) setRoles(r);
      setError('');
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load users');
    }
  }, [can]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    load().finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [load]);

  const selectableRoles = useMemo(
    () => roles.filter((role) => SELECTABLE_ROLES.includes(role.role_name)),
    [roles],
  );

  const selectedRole = useMemo(
    () => selectableRoles.find((role) => role.id === form.roleId) ?? null,
    [selectableRoles, form.roleId],
  );

  const groupedPermissions = useMemo(() => {
    const groups: Record<string, T.Permission[]> = {};
    for (const perm of selectedRole?.permissions ?? []) {
      (groups[perm.module] ??= []).push(perm);
    }
    return Object.entries(groups);
  }, [selectedRole]);

  const originalRolePermissionIds = useMemo(
    () => (selectedRole?.permissions ?? []).map((p) => p.id).sort(),
    [selectedRole],
  );

  const permissionsChanged = useMemo(() => {
    const current = [...form.permissionIds].sort();
    return (
      current.length !== originalRolePermissionIds.length ||
      current.some((id, index) => id !== originalRolePermissionIds[index])
    );
  }, [form.permissionIds, originalRolePermissionIds]);

  const setField = <K extends keyof UserFormState>(key: K, value: UserFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const selectRole = (roleId: string) => {
    const role = selectableRoles.find((r) => r.id === roleId);
    setForm((prev) => ({
      ...prev,
      roleId,
      permissionIds: (role?.permissions ?? []).map((p) => p.id),
    }));
  };

  const togglePermission = (permissionId: string) => {
    setForm((prev) => ({
      ...prev,
      permissionIds: prev.permissionIds.includes(permissionId)
        ? prev.permissionIds.filter((id) => id !== permissionId)
        : [...prev.permissionIds, permissionId],
    }));
  };

  const openCreate = () => {
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setNotice('');
    setView('form');
  };

  const openEdit = async (row: T.User) => {
    setEditingUser(row);
    setFormError('');
    setNotice('');
    setView('form');
    setFormLoading(true);
    try {
      const detail = await api<T.User>(`/users/${row.id}`);
      setEditingUser(detail);
      const roleId =
        (detail.roles ?? []).find((r) => SELECTABLE_ROLES.includes(r.role_name))?.id ?? '';
      const role = selectableRoles.find((r) => r.id === roleId);
      setForm({
        employeeId: detail.employee_id ?? '',
        name: detail.name ?? '',
        email: detail.email ?? '',
        phone: detail.phone ?? '',
        dateOfBirth: dateInput(detail.date_of_birth),
        profilePhoto: detail.profile_photo ?? '',
        gender: detail.gender ?? '',
        designation: detail.designation ?? '',
        departmentId: detail.department_id ?? '',
        employeeType: detail.employee_type ?? '',
        joiningDate: dateInput(detail.joining_date),
        reportingManagerId: detail.reporting_manager_id ?? '',
        locationId: detail.location_id ?? '',
        employmentStatus: detail.employment_status ?? 'Active',
        username: detail.username ?? '',
        password: '',
        confirmPassword: '',
        status: detail.status ?? 'active',
        mustChangePassword: detail.must_change_password === true,
        accountExpiryDate: dateInput(detail.account_expiry_date),
        roleId,
        permissionIds: (role?.permissions ?? []).map((p) => p.id),
      });
    } catch (err: any) {
      setFormError(err?.message ?? 'Failed to load user');
    } finally {
      setFormLoading(false);
    }
  };

  const closeForm = () => {
    setView('list');
    setEditingUser(null);
    setFormError('');
  };

  const handlePhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Profile photograph must be an image file.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFormError('Profile photograph must be 2 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setFormError('');
      setField('profilePhoto', String(reader.result ?? ''));
    };
    reader.readAsDataURL(file);
  };

  const validate = (): string => {
    if (!form.name.trim()) return 'Full name is required.';
    if (!EMAIL_PATTERN.test(form.email.trim())) return 'Enter a valid email address.';
    if (!form.roleId) return 'Select a role and access level.';
    if (!editingUser) {
      if (form.password.length < 6) return 'Password must be at least 6 characters.';
      if (form.password !== form.confirmPassword) {
        return 'Password and confirm password do not match.';
      }
    } else if (form.password && form.password.length < 6) {
      return 'New password must be at least 6 characters.';
    } else if (form.password && form.password !== form.confirmPassword) {
      return 'Password and confirm password do not match.';
    }
    const selfId = editingUser?.id;
    const email = form.email.trim().toLowerCase();
    if (users.some((u) => u.id !== selfId && u.email.toLowerCase() === email)) {
      return 'A user with this email already exists.';
    }
    const empId = form.employeeId.trim().toLowerCase();
    if (
      empId &&
      users.some((u) => u.id !== selfId && (u.employee_id ?? '').toLowerCase() === empId)
    ) {
      return 'This employee ID is already in use.';
    }
    const username = form.username.trim().toLowerCase();
    if (
      username &&
      users.some((u) => u.id !== selfId && (u.username ?? '').toLowerCase() === username)
    ) {
      return 'This username is already in use.';
    }
    return '';
  };

  const submitUser = async (action: 'save' | 'another') => {
    const validationError = validate();
    if (validationError) {
      setFormError(validationError);
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const body: any = {
        employeeId: form.employeeId.trim() || undefined,
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        dateOfBirth: form.dateOfBirth || null,
        profilePhoto: form.profilePhoto || null,
        gender: form.gender || null,
        designation: form.designation.trim() || null,
        departmentId: form.departmentId || null,
        employeeType: form.employeeType || null,
        joiningDate: form.joiningDate || null,
        reportingManagerId: form.reportingManagerId || null,
        locationId: form.locationId || null,
        employmentStatus: form.employmentStatus || null,
        username: form.username.trim() || undefined,
        status: form.status,
        mustChangePassword: form.mustChangePassword,
        accountExpiryDate: form.accountExpiryDate || null,
        roleIds: form.roleId ? [form.roleId] : [],
      };
      if (form.password) {
        body.password = form.password;
        body.confirmPassword = form.confirmPassword;
      }

      if (!editingUser) {
        await api('/users', { method: 'POST', body });
      } else {
        await api(`/users/${editingUser.id}`, { method: 'PUT', body });
      }

      if (form.roleId && permissionsChanged && can('roles.update')) {
        await api(`/roles/${form.roleId}`, {
          method: 'PUT',
          body: { permissionIds: form.permissionIds },
        });
      }

      await load();

      if (action === 'another' && !editingUser) {
        setForm(EMPTY_FORM);
        setNotice('User created successfully. Add another user.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setNotice(editingUser ? 'User updated successfully.' : 'User created successfully.');
        setView('list');
        setEditingUser(null);
      }
    } catch (err: any) {
      setFormError(err?.message ?? 'Action failed');
    } finally {
      setSaving(false);
    }
  };

  const submitPasswordReset = async (e: FormEvent) => {
    e.preventDefault();
    if (!passwordModal) return;
    setPasswordError('');
    try {
      await api(`/users/${passwordModal.id}/reset-password`, {
        method: 'POST',
        body: { password: newPassword },
      });
      setNotice(`Password reset for ${passwordModal.name}.`);
      setPasswordModal(null);
      setNewPassword('');
    } catch (err: any) {
      setPasswordError(err?.message ?? 'Action failed');
    }
  };

  const toggleStatus = async (row: T.User) => {
    const next = row.status === 'active' ? 'inactive' : 'active';
    if (!window.confirm(`${next === 'inactive' ? 'Deactivate' : 'Activate'} ${row.name}?`)) return;
    try {
      await api(`/users/${row.id}`, { method: 'PUT', body: { status: next } });
      setNotice(`${row.name} is now ${next}.`);
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Action failed');
    }
  };

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.employee_id ?? '').toLowerCase().includes(q) ||
      (u.username ?? '').toLowerCase().includes(q)
    );
  });

  const otherUsers = users.filter((u) => u.id !== editingUser?.id);

  if (view === 'form' && (editingUser ? can('users.update') : can('users.create'))) {
    return (
      <div>
        <PageHeader
          title={editingUser ? 'Edit User' : 'Create User'}
          subtitle={
            editingUser
              ? `Update the employee profile for ${editingUser.name}.`
              : 'Add a complete employee profile, account, role and access details.'
          }
          actions={
            <Button variant="secondary" onClick={closeForm}>
              Back to User Management
            </Button>
          }
        />

        {notice && (
          <div className="mb-4">
            <Alert kind="success">{notice}</Alert>
          </div>
        )}
        {formError && (
          <div className="mb-4">
            <Alert kind="error">{formError}</Alert>
          </div>
        )}

        {formLoading ? (
          <Loading label="Loading user profile..." />
        ) : (
          <form
            className="space-y-6"
            onSubmit={(e) => {
              e.preventDefault();
              void submitUser('save');
            }}
          >
            <SectionCard
              letter="A"
              title="Personal Information"
              description="Basic details of the employee."
            >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field
                  label="Employee ID"
                  hint="Leave blank to generate the next employee ID automatically."
                >
                  <input
                    className="input"
                    value={form.employeeId}
                    onChange={(e) => setField('employeeId', e.target.value)}
                    placeholder="For example: EMP-006"
                  />
                </Field>
                <Field label="Full Name *">
                  <input
                    className="input"
                    value={form.name}
                    onChange={(e) => setField('name', e.target.value)}
                    required
                  />
                </Field>
                <Field label="Email Address *">
                  <input
                    className="input"
                    type="email"
                    value={form.email}
                    onChange={(e) => setField('email', e.target.value)}
                    required
                  />
                </Field>
                <Field label="Phone Number">
                  <input
                    className="input"
                    value={form.phone}
                    onChange={(e) => setField('phone', e.target.value)}
                    placeholder="For example: +91 98765 43210"
                  />
                </Field>
                <Field label="Date of Birth">
                  <input
                    className="input"
                    type="date"
                    value={form.dateOfBirth}
                    onChange={(e) => setField('dateOfBirth', e.target.value)}
                  />
                </Field>
                <Field label="Gender (optional)">
                  <select
                    className="input"
                    value={form.gender}
                    onChange={(e) => setField('gender', e.target.value)}
                  >
                    <option value="">Not specified</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </Field>
                <div className="sm:col-span-2 lg:col-span-3">
                  <div className="label">Profile Photograph</div>
                  <div className="flex flex-wrap items-center gap-4">
                    {form.profilePhoto ? (
                      <img
                        src={form.profilePhoto}
                        alt="Profile preview"
                        className="h-20 w-20 rounded-full border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-20 w-20 items-center justify-center rounded-full border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400">
                        No photo
                      </div>
                    )}
                    <div className="space-y-2">
                      <input
                        type="file"
                        accept="image/*"
                        className="block text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-brand-700 hover:file:bg-brand-100"
                        onChange={handlePhoto}
                      />
                      {form.profilePhoto && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setField('profilePhoto', '')}
                        >
                          Remove photo
                        </Button>
                      )}
                      <p className="text-xs text-slate-400">Image file, 2 MB or smaller.</p>
                    </div>
                  </div>
                </div>
              </div>
            </SectionCard>

            <SectionCard
              letter="B"
              title="Employment Information"
              description="Job, department and reporting details."
            >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Designation">
                  <input
                    className="input"
                    value={form.designation}
                    onChange={(e) => setField('designation', e.target.value)}
                    placeholder="For example: IT Support Executive"
                  />
                </Field>
                <Field label="Department">
                  <select
                    className="input"
                    value={form.departmentId}
                    onChange={(e) => setField('departmentId', e.target.value)}
                  >
                    <option value="">None</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Employee Type">
                  <select
                    className="input"
                    value={form.employeeType}
                    onChange={(e) => setField('employeeType', e.target.value)}
                  >
                    <option value="">Not specified</option>
                    <option value="Full-time">Full-time</option>
                    <option value="Part-time">Part-time</option>
                    <option value="Contract">Contract</option>
                    <option value="Intern">Intern</option>
                    <option value="Consultant">Consultant</option>
                  </select>
                </Field>
                <Field label="Joining Date">
                  <input
                    className="input"
                    type="date"
                    value={form.joiningDate}
                    onChange={(e) => setField('joiningDate', e.target.value)}
                  />
                </Field>
                <Field label="Reporting Manager">
                  <select
                    className="input"
                    value={form.reportingManagerId}
                    onChange={(e) => setField('reportingManagerId', e.target.value)}
                  >
                    <option value="">None</option>
                    {otherUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.employee_id})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Location">
                  <select
                    className="input"
                    value={form.locationId}
                    onChange={(e) => setField('locationId', e.target.value)}
                  >
                    <option value="">None</option>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Employment Status">
                  <select
                    className="input"
                    value={form.employmentStatus}
                    onChange={(e) => setField('employmentStatus', e.target.value)}
                  >
                    <option value="Active">Active</option>
                    <option value="Probation">Probation</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Resigned">Resigned</option>
                    <option value="Terminated">Terminated</option>
                  </select>
                </Field>
              </div>
            </SectionCard>

            <SectionCard
              letter="C"
              title="Account Information"
              description="Login details and account controls."
            >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Username" hint="Leave blank to use the email name as username.">
                  <input
                    className="input"
                    value={form.username}
                    onChange={(e) => setField('username', e.target.value)}
                    placeholder="For example: neha.employee"
                  />
                </Field>
                <Field label="Email / Login ID *">
                  <input
                    className="input"
                    type="email"
                    value={form.email}
                    onChange={(e) => setField('email', e.target.value)}
                    required
                  />
                </Field>
                <Field
                  label={editingUser ? 'New Password (optional)' : 'Password *'}
                  hint="At least 6 characters."
                >
                  <input
                    className="input"
                    type="password"
                    value={form.password}
                    onChange={(e) => setField('password', e.target.value)}
                    required={!editingUser}
                    autoComplete="new-password"
                  />
                </Field>
                <Field label={editingUser ? 'Confirm New Password' : 'Confirm Password *'}>
                  <input
                    className="input"
                    type="password"
                    value={form.confirmPassword}
                    onChange={(e) => setField('confirmPassword', e.target.value)}
                    required={!editingUser && !!form.password}
                    autoComplete="new-password"
                  />
                </Field>
                <Field label="Account Status">
                  <select
                    className="input"
                    value={form.status}
                    onChange={(e) => setField('status', e.target.value)}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="locked">Locked</option>
                  </select>
                </Field>
                <Field label="Account Expiry Date (optional)">
                  <input
                    className="input"
                    type="date"
                    value={form.accountExpiryDate}
                    onChange={(e) => setField('accountExpiryDate', e.target.value)}
                  />
                </Field>
                <label className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm sm:col-span-2 lg:col-span-1">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={form.mustChangePassword}
                    onChange={(e) => setField('mustChangePassword', e.target.checked)}
                  />
                  <span>
                    <span className="block font-medium text-slate-700">
                      Password Change Required
                    </span>
                    <span className="block text-xs text-slate-400">
                      Mark the account so the user must change the password.
                    </span>
                  </span>
                </label>
              </div>
            </SectionCard>

            <SectionCard
              letter="D"
              title="Role and Access"
              description="Select the access level. Permissions for the selected role appear below."
            >
              <div className="grid gap-2 sm:grid-cols-2">
                {selectableRoles.length === 0 && (
                  <p className="text-sm text-slate-400">
                    No selectable roles found. Check your permissions.
                  </p>
                )}
                {selectableRoles.map((role) => (
                  <label
                    key={role.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition ${
                      form.roleId === role.id
                        ? 'border-brand-300 bg-brand-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="access-role"
                      className="mt-0.5"
                      checked={form.roleId === role.id}
                      onChange={() => selectRole(role.id)}
                    />
                    <span>
                      <span className="block font-medium text-slate-800">{role.role_name}</span>
                      <span className="block text-xs text-slate-500">
                        {role.description || 'No responsibilities described.'}
                      </span>
                    </span>
                  </label>
                ))}
              </div>

              {selectedRole && (
                <div className="mt-5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="label mb-0">Permissions for {selectedRole.role_name}</div>
                    {!can('roles.update') && (
                      <span className="text-xs text-slate-400">
                        You cannot change role permissions.
                      </span>
                    )}
                  </div>
                  {permissionsChanged && can('roles.update') && (
                    <div className="mb-3">
                      <Alert kind="info">
                        Permission changes apply to all users with the role "
                        {selectedRole.role_name}". Save the user to keep these changes.
                      </Alert>
                    </div>
                  )}
                  <div className="space-y-3 rounded-lg border border-slate-200 p-3">
                    {groupedPermissions.length === 0 && (
                      <p className="text-sm text-slate-400">No permissions assigned to this role.</p>
                    )}
                    {groupedPermissions.map(([moduleName, perms]) => (
                      <div key={moduleName}>
                        <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          {moduleLabel(moduleName)}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {perms.map((p) => {
                            const checked = form.permissionIds.includes(p.id);
                            return (
                              <label
                                key={p.id}
                                title={p.permission_code}
                                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                                  checked
                                    ? 'border-brand-300 bg-brand-50 text-brand-700'
                                    : 'border-slate-200 text-slate-600'
                                } ${can('roles.update') ? 'cursor-pointer hover:bg-slate-50' : 'opacity-80'}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={!can('roles.update')}
                                  onChange={() => togglePermission(p.id)}
                                />
                                {permissionLabel(p.permission_code)}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </SectionCard>

            <SectionCard
              letter="E"
              title="Asset Information"
              description="Assets assigned to the user, allocation history and return status."
            >
              {!editingUser ? (
                <Alert kind="info">
                  Asset information will appear here after the user is saved and assets are
                  assigned.
                </Alert>
              ) : (
                <div className="space-y-5">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg bg-slate-50 p-3">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Currently Assigned Assets
                      </div>
                      <div className="mt-1 text-xl font-bold text-slate-900">
                        {editingUser.returnStatus?.activeCount ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Asset Return Status
                      </div>
                      <div className="mt-1 text-sm font-medium text-slate-800">
                        {(editingUser.returnStatus?.activeCount ?? 0) > 0
                          ? 'Assets currently with employee'
                          : 'No active assigned assets'}
                      </div>
                      <div className="text-xs text-slate-500">
                        Returned: {editingUser.returnStatus?.returnedCount ?? 0}
                        {editingUser.returnStatus?.lastReturnedDate
                          ? ` · Last return ${formatDate(editingUser.returnStatus.lastReturnedDate)}`
                          : ''}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        History records
                      </div>
                      <div className="mt-1 text-xl font-bold text-slate-900">
                        {editingUser.allocationHistory?.length ?? 0}
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Currently Assigned Assets
                    </h3>
                    <div className="table-wrap">
                      <table className="w-full">
                        <thead className="bg-slate-50">
                          <tr>
                            <th className="th">Asset</th>
                            <th className="th">Category</th>
                            <th className="th">Allocated</th>
                            <th className="th">Expected Return</th>
                            <th className="th">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(editingUser.assignedAssets ?? []).length === 0 && (
                            <EmptyState message="No assets are currently assigned." />
                          )}
                          {(editingUser.assignedAssets ?? []).map((a) => (
                            <tr key={a.id}>
                              <td className="td">
                                <div className="font-medium text-slate-800">{a.asset_name}</div>
                                <div className="font-mono text-xs text-slate-400">
                                  {a.asset_code}
                                </div>
                              </td>
                              <td className="td">{a.category_name ?? '—'}</td>
                              <td className="td">{formatDate(a.allocation_date)}</td>
                              <td className="td">{formatDate(a.expected_return_date)}</td>
                              <td className="td">
                                <Badge value={a.status} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Asset Allocation History
                    </h3>
                    <div className="table-wrap">
                      <table className="w-full">
                        <thead className="bg-slate-50">
                          <tr>
                            <th className="th">Allocation</th>
                            <th className="th">Asset</th>
                            <th className="th">Allocated</th>
                            <th className="th">Returned</th>
                            <th className="th">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(editingUser.allocationHistory ?? []).length === 0 && (
                            <EmptyState message="No allocation history yet." />
                          )}
                          {(editingUser.allocationHistory ?? []).map((a) => (
                            <tr key={a.id}>
                              <td className="td font-mono text-xs">{a.allocation_number}</td>
                              <td className="td">
                                <div className="font-medium text-slate-800">{a.asset_name}</div>
                                <div className="font-mono text-xs text-slate-400">
                                  {a.asset_code}
                                </div>
                              </td>
                              <td className="td">{formatDate(a.allocation_date)}</td>
                              <td className="td">{formatDate(a.returned_date)}</td>
                              <td className="td">
                                <Badge value={a.status} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </SectionCard>

            <div className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
              <Button type="button" variant="secondary" onClick={closeForm} disabled={saving}>
                Cancel
              </Button>
              {!editingUser && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void submitUser('another')}
                  disabled={saving}
                >
                  Save and Add Another
                </Button>
              )}
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : editingUser ? 'Save Changes' : 'Save User'}
              </Button>
            </div>
          </form>
        )}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="User Management"
        subtitle="Create users, set roles and permissions, manage employee profiles and account status."
        actions={
          <>
            <input
              className="input w-56"
              placeholder="Search users..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {can('users.create') && <Button onClick={openCreate}>+ Create User</Button>}
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert kind="error">{error}</Alert>
        </div>
      )}
      {notice && (
        <div className="mb-4">
          <Alert kind="success">{notice}</Alert>
        </div>
      )}

      {loading ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Employee</th>
                <th className="th">Email / Username</th>
                <th className="th">Department</th>
                <th className="th">Roles</th>
                <th className="th">Account Status</th>
                <th className="th">Last login</th>
                <th className="th">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 && <EmptyState message="No users found." />}
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="td">
                    <div className="flex items-center gap-3">
                      {u.profile_photo ? (
                        <img
                          src={u.profile_photo}
                          alt={u.name}
                          className="h-9 w-9 rounded-full border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
                          {u.name
                            .split(' ')
                            .map((part) => part[0])
                            .slice(0, 2)
                            .join('')
                            .toUpperCase()}
                        </div>
                      )}
                      <div>
                        <div className="font-medium text-slate-800">{u.name}</div>
                        <div className="font-mono text-xs text-slate-400">{u.employee_id}</div>
                        {u.designation && (
                          <div className="text-xs text-slate-500">{u.designation}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="td">
                    <div>{u.email}</div>
                    {u.username && (
                      <div className="font-mono text-xs text-slate-400">@{u.username}</div>
                    )}
                  </td>
                  <td className="td">{u.department_name ?? '—'}</td>
                  <td className="td">
                    <div className="flex flex-wrap gap-1">
                      {(u.roles ?? []).map((r) => (
                        <span
                          key={r.id}
                          className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-600/10"
                        >
                          {r.role_name}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="td">
                    <Badge value={u.status} />
                    {u.employment_status && u.employment_status !== 'Active' && (
                      <div className="mt-1 text-xs text-slate-500">{u.employment_status}</div>
                    )}
                  </td>
                  <td className="td text-xs">{formatDateTime(u.last_login_at)}</td>
                  <td className="td">
                    <div className="flex flex-wrap gap-1.5">
                      {can('users.update') && (
                        <>
                          <Button size="sm" variant="secondary" onClick={() => void openEdit(u)}>
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setPasswordModal(u);
                              setNewPassword('');
                              setPasswordError('');
                            }}
                          >
                            Reset password
                          </Button>
                          {u.id !== me?.id && (
                            <Button
                              size="sm"
                              variant={u.status === 'active' ? 'ghost' : 'success'}
                              onClick={() => toggleStatus(u)}
                            >
                              {u.status === 'active' ? 'Deactivate' : 'Activate'}
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={passwordModal !== null}
        title={`Reset password${passwordModal ? ` — ${passwordModal.name}` : ''}`}
        onClose={() => setPasswordModal(null)}
      >
        <form onSubmit={submitPasswordReset} className="space-y-4">
          {passwordError && <Alert kind="error">{passwordError}</Alert>}
          <Field label="New password *" hint="At least 6 characters">
            <input
              className="input"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPasswordModal(null)}>
              Cancel
            </Button>
            <Button type="submit">Reset password</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
