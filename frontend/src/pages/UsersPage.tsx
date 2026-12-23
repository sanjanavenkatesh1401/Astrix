import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, formatDateTime } from '../lib/api';
import * as T from '../lib/types';
import { useAuth } from '../context/AuthContext';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Field,
  Loading,
  Modal,
  PageHeader,
} from '../components/ui';

export default function UsersPage() {
  const { can, user: me } = useAuth();
  const [users, setUsers] = useState<T.User[]>([]);
  const [departments, setDepartments] = useState<T.Department[]>([]);
  const [locations, setLocations] = useState<T.LocationItem[]>([]);
  const [roles, setRoles] = useState<T.Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [modal, setModal] = useState<'create' | 'edit' | 'password' | null>(null);
  const [selected, setSelected] = useState<T.User | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [search, setSearch] = useState('');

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

  const openCreate = () => {
    setSelected(null);
    setForm({
      employeeId: '',
      name: '',
      email: '',
      password: '',
      designation: '',
      departmentId: '',
      locationId: '',
      status: 'active',
      roleIds: [],
    });
    setFormError('');
    setNotice('');
    setModal('create');
  };

  const openEdit = (row: T.User) => {
    setSelected(row);
    setForm({
      employeeId: row.employee_id,
      name: row.name,
      email: row.email,
      password: '',
      designation: row.designation ?? '',
      departmentId: row.department_id ?? '',
      locationId: row.location_id ?? '',
      status: row.status,
      roleIds: (row.roles ?? []).map((r) => r.id),
    });
    setFormError('');
    setNotice('');
    setModal('edit');
  };

  const toggleRole = (roleId: string) => {
    const current: string[] = form.roleIds ?? [];
    setForm({
      ...form,
      roleIds: current.includes(roleId)
        ? current.filter((id) => id !== roleId)
        : [...current, roleId],
    });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (modal === 'create') {
        await api('/users', {
          method: 'POST',
          body: {
            employeeId: form.employeeId,
            name: form.name,
            email: form.email,
            password: form.password,
            designation: form.designation || null,
            departmentId: form.departmentId || null,
            locationId: form.locationId || null,
            status: form.status,
            roleIds: form.roleIds,
          },
        });
        setNotice('User created successfully.');
      } else if (modal === 'edit' && selected) {
        const body: any = {
          employeeId: form.employeeId,
          name: form.name,
          email: form.email,
          designation: form.designation || null,
          departmentId: form.departmentId || null,
          locationId: form.locationId || null,
          status: form.status,
          roleIds: form.roleIds,
        };
        if (form.password) body.password = form.password;
        await api(`/users/${selected.id}`, { method: 'PUT', body });
        setNotice('User updated successfully.');
      } else if (modal === 'password' && selected) {
        await api(`/users/${selected.id}/reset-password`, {
          method: 'POST',
          body: { password: form.password },
        });
        setNotice(`Password reset for ${selected.name}.`);
      }
      setModal(null);
      await load();
    } catch (err: any) {
      setFormError(err?.message ?? 'Action failed');
    } finally {
      setSaving(false);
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
      (u.employee_id ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <PageHeader
        title="Users"
        subtitle="Create users, assign roles, deactivate accounts and reset passwords."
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
                <th className="th">Email</th>
                <th className="th">Department</th>
                <th className="th">Roles</th>
                <th className="th">Status</th>
                <th className="th">Last login</th>
                <th className="th">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 && <EmptyState message="No users found." />}
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="td">
                    <div className="font-medium text-slate-800">{u.name}</div>
                    <div className="font-mono text-xs text-slate-400">{u.employee_id}</div>
                    {u.designation && (
                      <div className="text-xs text-slate-500">{u.designation}</div>
                    )}
                  </td>
                  <td className="td">{u.email}</td>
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
                  </td>
                  <td className="td text-xs">{formatDateTime(u.last_login_at)}</td>
                  <td className="td">
                    <div className="flex flex-wrap gap-1.5">
                      {can('users.update') && (
                        <>
                          <Button size="sm" variant="secondary" onClick={() => openEdit(u)}>
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setSelected(u);
                              setForm({ password: '' });
                              setFormError('');
                              setModal('password');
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
        open={modal === 'create' || modal === 'edit'}
        title={modal === 'create' ? 'Create User' : 'Edit User'}
        onClose={() => setModal(null)}
        wide
      >
        <form onSubmit={submit} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Employee ID *">
              <input
                className="input"
                value={form.employeeId ?? ''}
                onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                required
              />
            </Field>
            <Field label="Full name *">
              <input
                className="input"
                value={form.name ?? ''}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </Field>
            <Field label="Email *">
              <input
                className="input"
                type="email"
                value={form.email ?? ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </Field>
            <Field label="Designation">
              <input
                className="input"
                value={form.designation ?? ''}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                placeholder="For example: IT Support Executive"
              />
            </Field>
            <Field
              label={modal === 'create' ? 'Password *' : 'New password (optional)'}
              hint="At least 6 characters"
            >
              <input
                className="input"
                type="password"
                value={form.password ?? ''}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required={modal === 'create'}
              />
            </Field>
            <Field label="Department">
              <select
                className="input"
                value={form.departmentId ?? ''}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
              >
                <option value="">None</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Location">
              <select
                className="input"
                value={form.locationId ?? ''}
                onChange={(e) => setForm({ ...form, locationId: e.target.value })}
              >
                <option value="">None</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Status">
              <select
                className="input"
                value={form.status ?? 'active'}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>
            </Field>
          </div>

          <div>
            <div className="label">Roles</div>
            {roles.length === 0 ? (
              <p className="text-sm text-slate-400">No roles available.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {roles.map((r) => (
                  <label
                    key={r.id}
                    className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={(form.roleIds ?? []).includes(r.id)}
                      onChange={() => toggleRole(r.id)}
                    />
                    <span>
                      <span className="block font-medium text-slate-700">{r.role_name}</span>
                      {r.description && (
                        <span className="block text-xs text-slate-400">{r.description}</span>
                      )}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : modal === 'create' ? 'Create user' : 'Save changes'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={modal === 'password'}
        title={`Reset password${selected ? ` — ${selected.name}` : ''}`}
        onClose={() => setModal(null)}
      >
        <form onSubmit={submit} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
          <Field label="New password *" hint="At least 6 characters">
            <input
              className="input"
              type="password"
              value={form.password ?? ''}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Reset password'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
