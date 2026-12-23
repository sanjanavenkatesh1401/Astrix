import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from '../lib/api';
import * as T from '../lib/types';
import { useAuth } from '../context/AuthContext';
import {
  actionsFor,
  moduleLabel,
  permissionLabel,
  responsibilitiesFor,
} from '../lib/access';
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

export default function RolesPage() {
  const { can } = useAuth();
  const [roles, setRoles] = useState<T.Role[]>([]);
  const [permissions, setPermissions] = useState<T.Permission[]>([]);
  const [people, setPeople] = useState<T.PersonAccess[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modal, setModal] = useState<'create' | 'edit' | null>(null);
  const [selected, setSelected] = useState<T.Role | null>(null);
  const [form, setForm] = useState<{ roleName: string; description: string; permissionIds: string[] }>({
    roleName: '',
    description: '',
    permissionIds: [],
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [personModal, setPersonModal] = useState<T.PersonAccess | null>(null);
  const [personRoleIds, setPersonRoleIds] = useState<string[]>([]);
  const [personSaving, setPersonSaving] = useState(false);
  const [personError, setPersonError] = useState('');

  const load = useCallback(async () => {
    try {
      const [r, p, u] = await Promise.all([
        api<T.Role[]>('/roles'),
        api<T.Permission[]>('/roles/permissions'),
        api<T.PersonAccess[]>('/roles/people'),
      ]);
      setRoles(r);
      setPermissions(p);
      setPeople(u);
      setError('');
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load roles');
    }
  }, []);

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

  const grouped = permissions.reduce<Record<string, T.Permission[]>>((acc, p) => {
    (acc[p.module] ??= []).push(p);
    return acc;
  }, {});

  const roleActions = (role: T.Role) => {
    const known = actionsFor([{ role_name: role.role_name }], []);
    if (known.length > 0) return known;
    return (role.permissions ?? []).map((p) => permissionLabel(p.permission_code));
  };

  const openCreate = () => {
    setSelected(null);
    setForm({ roleName: '', description: '', permissionIds: [] });
    setFormError('');
    setNotice('');
    setModal('create');
  };

  const openEdit = (role: T.Role) => {
    setSelected(role);
    setForm({
      roleName: role.role_name,
      description: role.description ?? '',
      permissionIds: (role.permissions ?? []).map((p) => p.id),
    });
    setFormError('');
    setNotice('');
    setModal('edit');
  };

  const togglePermission = (id: string) => {
    setForm((prev) => ({
      ...prev,
      permissionIds: prev.permissionIds.includes(id)
        ? prev.permissionIds.filter((x) => x !== id)
        : [...prev.permissionIds, id],
    }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (modal === 'create') {
        await api('/roles', { method: 'POST', body: form });
        setNotice('Role created successfully.');
      } else if (modal === 'edit' && selected) {
        await api(`/roles/${selected.id}`, { method: 'PUT', body: form });
        setNotice('Role updated successfully.');
      }
      setModal(null);
      await load();
    } catch (err: any) {
      setFormError(err?.message ?? 'Action failed');
    } finally {
      setSaving(false);
    }
  };

  const openPerson = (person: T.PersonAccess) => {
    setPersonModal(person);
    setPersonRoleIds((person.roles ?? []).map((r) => r.id));
    setPersonError('');
    setNotice('');
  };

  const togglePersonRole = (roleId: string) => {
    setPersonRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId],
    );
  };

  const submitPerson = async (e: FormEvent) => {
    e.preventDefault();
    if (!personModal) return;
    setPersonSaving(true);
    setPersonError('');
    try {
      await api(`/users/${personModal.id}`, {
        method: 'PUT',
        body: { roleIds: personRoleIds },
      });
      setNotice(`Roles updated for ${personModal.name}.`);
      setPersonModal(null);
      await load();
    } catch (err: any) {
      setPersonError(err?.message ?? 'Action failed');
    } finally {
      setPersonSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Roles & Permissions"
        subtitle="See who can do what, and manage the roles and responsibilities of your people."
        actions={can('roles.create') && <Button onClick={openCreate}>+ Create Role</Button>}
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
        <>
          <section className="mb-10">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-800">People and their access</h2>
                <p className="text-sm text-slate-500">
                  Every employee, their role, responsibilities and allowed actions.
                </p>
              </div>
              <span className="text-xs font-medium text-slate-500">{people.length} people</span>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {people.length === 0 && (
                <Card>
                  <EmptyState message="No employees found." />
                </Card>
              )}
              {people.map((person) => {
                const responsibilities = responsibilitiesFor(person.roles ?? []);
                const actions = actionsFor(person.roles ?? [], person.permissions ?? []);
                return (
                  <Card key={person.id} className="!p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-slate-900">{person.name}</h3>
                          <Badge value={person.status} />
                        </div>
                        <div className="truncate text-sm text-slate-500">{person.email}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          Department: <span className="font-medium text-slate-700">{person.department_name ?? '—'}</span>
                          {' · '}
                          Designation: <span className="font-medium text-slate-700">{person.designation ?? '—'}</span>
                        </div>
                      </div>
                      {can('users.update') && (
                        <Button size="sm" variant="secondary" onClick={() => openPerson(person)}>
                          Change role
                        </Button>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(person.roles ?? []).length === 0 && (
                        <span className="text-xs text-slate-400">No role assigned.</span>
                      )}
                      {(person.roles ?? []).map((r) => (
                        <span
                          key={r.id}
                          className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-600/10"
                        >
                          {r.role_name}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 text-sm">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Work responsibilities
                      </div>
                      {responsibilities.length === 0 ? (
                        <p className="text-slate-400">No responsibilities described.</p>
                      ) : (
                        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-600">
                          {responsibilities.map((text) => (
                            <li key={text}>{text}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="mt-3 text-sm">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Allowed actions and permissions
                      </div>
                      {actions.length === 0 ? (
                        <p className="text-slate-400">No permissions assigned.</p>
                      ) : (
                        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-600">
                          {actions.map((text) => (
                            <li key={text}>{text}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>

          <section>
            <div className="mb-3">
              <h2 className="text-base font-semibold text-slate-800">Roles and permitted actions</h2>
              <p className="text-sm text-slate-500">
                Each role groups a set of responsibilities and allowed actions.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {roles.map((role) => {
                const actions = roleActions(role);
                return (
                  <Card key={role.id} className="!p-5">
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-slate-800">{role.role_name}</h3>
                        <p className="mt-1 text-sm text-slate-500">
                          {role.description || 'No responsibilities described.'}
                        </p>
                      </div>
                      {can('roles.update') && (
                        <Button size="sm" variant="secondary" onClick={() => openEdit(role)}>
                          Edit
                        </Button>
                      )}
                    </div>
                    <div className="mt-3">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Permitted actions
                      </div>
                      {actions.length === 0 ? (
                        <p className="mt-1 text-xs text-slate-400">No permissions assigned.</p>
                      ) : (
                        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-600">
                          {actions.map((text) => (
                            <li key={text}>{text}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>
        </>
      )}

      <Modal
        open={modal !== null}
        title={modal === 'create' ? 'Create Role' : 'Edit Role'}
        onClose={() => setModal(null)}
        wide
      >
        <form onSubmit={submit} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
          <Field label="Role name *">
            <input
              className="input"
              value={form.roleName}
              onChange={(e) => setForm({ ...form, roleName: e.target.value })}
              required
            />
          </Field>
          <Field label="Work responsibilities" hint="Shown to people as what this role does.">
            <textarea
              className="input"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <div>
            <div className="label">Allowed actions and permissions</div>
            <div className="max-h-80 space-y-3 overflow-y-auto rounded-lg border border-slate-200 p-3">
              {Object.entries(grouped).map(([moduleName, perms]) => (
                <div key={moduleName}>
                  <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {moduleLabel(moduleName)}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {perms.map((p) => (
                      <label
                        key={p.id}
                        title={p.permission_code}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                          form.permissionIds.includes(p.id)
                            ? 'border-brand-300 bg-brand-50 text-brand-700'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={form.permissionIds.includes(p.id)}
                          onChange={() => togglePermission(p.id)}
                        />
                        {permissionLabel(p.permission_code)}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save role'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={personModal !== null}
        title={`Change role${personModal ? ` — ${personModal.name}` : ''}`}
        onClose={() => setPersonModal(null)}
        wide
      >
        <form onSubmit={submitPerson} className="space-y-4">
          {personError && <Alert kind="error">{personError}</Alert>}
          {personModal && (
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <div className="font-medium text-slate-800">{personModal.name}</div>
              <div className="text-xs text-slate-500">
                {personModal.email} · {personModal.department_name ?? 'No department'} ·{' '}
                {personModal.designation ?? 'No designation'}
              </div>
            </div>
          )}
          <div>
            <div className="label">Assigned roles</div>
            <p className="mb-2 text-xs text-slate-500">
              Select the roles for this person. Clear all roles to revoke access.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {roles.map((r) => (
                <label
                  key={r.id}
                  className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={personRoleIds.includes(r.id)}
                    onChange={() => togglePersonRole(r.id)}
                  />
                  <span>
                    <span className="block font-medium text-slate-700">{r.role_name}</span>
                    <span className="block text-xs text-slate-500">
                      {r.description || 'No responsibilities described.'}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPersonModal(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={personSaving}>
              {personSaving ? 'Saving...' : 'Save roles'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
