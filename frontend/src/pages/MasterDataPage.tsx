import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from '../lib/api';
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

type Tab = 'departments' | 'locations' | 'categories';

export default function MasterDataPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>('departments');
  const [departments, setDepartments] = useState<T.Department[]>([]);
  const [locations, setLocations] = useState<T.LocationItem[]>([]);
  const [categories, setCategories] = useState<T.Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [modal, setModal] = useState<'create' | 'edit' | null>(null);
  const [selected, setSelected] = useState<any>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    try {
      const [d, l, c] = await Promise.all([
        api<T.Department[]>('/master-data/departments'),
        api<T.LocationItem[]>('/master-data/locations'),
        api<T.Category[]>('/master-data/categories'),
      ]);
      setDepartments(d);
      setLocations(l);
      setCategories(c);
      setError('');
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load master data');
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

  const openCreate = () => {
    setSelected(null);
    setFormError('');
    setNotice('');
    if (tab === 'departments') setForm({ departmentCode: '', name: '', status: 'active' });
    if (tab === 'locations') setForm({ locationCode: '', name: '', address: '', country: '', status: 'active' });
    if (tab === 'categories') setForm({ categoryName: '', description: '', status: 'active' });
    setModal('create');
  };

  const openEdit = (row: any) => {
    setSelected(row);
    setFormError('');
    setNotice('');
    if (tab === 'departments') {
      setForm({ departmentCode: row.department_code, name: row.name, status: row.status });
    } else if (tab === 'locations') {
      setForm({
        locationCode: row.location_code,
        name: row.name,
        address: row.address ?? '',
        country: row.country ?? '',
        status: row.status,
      });
    } else {
      setForm({
        categoryName: row.category_name,
        description: row.description ?? '',
        status: row.status,
      });
    }
    setModal('edit');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const base = `/master-data/${tab}`;
      if (modal === 'create') {
        await api(base, { method: 'POST', body: form });
        setNotice('Record created successfully.');
      } else if (modal === 'edit' && selected) {
        await api(`${base}/${selected.id}`, { method: 'PUT', body: form });
        setNotice('Record updated successfully.');
      }
      setModal(null);
      await load();
    } catch (err: any) {
      setFormError(err?.message ?? 'Action failed');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row: any) => {
    const label = row.name ?? row.category_name;
    if (!window.confirm(`Delete "${label}"?`)) return;
    try {
      await api(`/master-data/${tab}/${row.id}`, { method: 'DELETE' });
      setNotice('Record deleted.');
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Delete failed');
    }
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: 'departments', label: `Departments (${departments.length})` },
    { key: 'locations', label: `Locations (${locations.length})` },
    { key: 'categories', label: `Asset Categories (${categories.length})` },
  ];

  return (
    <div>
      <PageHeader
        title="Master Data"
        subtitle="Departments, locations and asset categories."
        actions={can('master_data.create') && <Button onClick={openCreate}>+ Add New</Button>}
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

      <div className="mb-4 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
              tab === t.key
                ? 'bg-brand-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">{tab === 'categories' ? 'Category' : 'Code'}</th>
                <th className="th">Name</th>
                {tab === 'locations' && <th className="th">Country</th>}
                {tab === 'locations' && <th className="th">Address</th>}
                {tab === 'categories' && <th className="th">Description</th>}
                <th className="th">Status</th>
                {tab !== 'categories' && <th className="th">Users</th>}
                {tab === 'categories' && <th className="th">Assets</th>}
                <th className="th">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tab === 'departments' && departments.length === 0 && (
                <EmptyState message="No departments yet." />
              )}
              {tab === 'departments' &&
                departments.map((d) => (
                  <tr key={d.id}>
                    <td className="td font-mono text-xs">{d.department_code}</td>
                    <td className="td font-medium text-slate-800">{d.name}</td>
                    <td className="td">
                      <Badge value={d.status} />
                    </td>
                    <td className="td">{d.user_count ?? 0}</td>
                    <td className="td">
                      <Actions
                        canEdit={can('master_data.update')}
                        canDelete={can('master_data.delete')}
                        onEdit={() => openEdit(d)}
                        onDelete={() => remove(d)}
                      />
                    </td>
                  </tr>
                ))}

              {tab === 'locations' && locations.length === 0 && (
                <EmptyState message="No locations yet." />
              )}
              {tab === 'locations' &&
                locations.map((l) => (
                  <tr key={l.id}>
                    <td className="td font-mono text-xs">{l.location_code}</td>
                    <td className="td font-medium text-slate-800">{l.name}</td>
                    <td className="td">{l.country ?? '—'}</td>
                    <td className="td">{l.address ?? '—'}</td>
                    <td className="td">
                      <Badge value={l.status} />
                    </td>
                    <td className="td">{l.user_count ?? 0}</td>
                    <td className="td">
                      <Actions
                        canEdit={can('master_data.update')}
                        canDelete={can('master_data.delete')}
                        onEdit={() => openEdit(l)}
                        onDelete={() => remove(l)}
                      />
                    </td>
                  </tr>
                ))}

              {tab === 'categories' && categories.length === 0 && (
                <EmptyState message="No categories yet." />
              )}
              {tab === 'categories' &&
                categories.map((c) => (
                  <tr key={c.id}>
                    <td className="td font-medium text-slate-800">{c.category_name}</td>
                    <td className="td">{c.category_name}</td>
                    <td className="td">{c.description ?? '—'}</td>
                    <td className="td">
                      <Badge value={c.status} />
                    </td>
                    <td className="td">{c.asset_count ?? 0}</td>
                    <td className="td">
                      <Actions
                        canEdit={can('master_data.update')}
                        canDelete={can('master_data.delete')}
                        onEdit={() => openEdit(c)}
                        onDelete={() => remove(c)}
                      />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modal !== null}
        title={`${modal === 'create' ? 'Add' : 'Edit'} ${
          tab === 'departments' ? 'Department' : tab === 'locations' ? 'Location' : 'Category'
        }`}
        onClose={() => setModal(null)}
      >
        <form onSubmit={submit} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
          {tab === 'departments' && (
            <>
              <Field label="Department code *">
                <input
                  className="input"
                  value={form.departmentCode ?? ''}
                  onChange={(e) => setForm({ ...form, departmentCode: e.target.value })}
                  required
                />
              </Field>
              <Field label="Name *">
                <input
                  className="input"
                  value={form.name ?? ''}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </Field>
            </>
          )}
          {tab === 'locations' && (
            <>
              <Field label="Location code *">
                <input
                  className="input"
                  value={form.locationCode ?? ''}
                  onChange={(e) => setForm({ ...form, locationCode: e.target.value })}
                  required
                />
              </Field>
              <Field label="Name *">
                <input
                  className="input"
                  value={form.name ?? ''}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </Field>
              <Field label="Country">
                <input
                  className="input"
                  value={form.country ?? ''}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                />
              </Field>
              <Field label="Address">
                <textarea
                  className="input"
                  rows={2}
                  value={form.address ?? ''}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </Field>
            </>
          )}
          {tab === 'categories' && (
            <>
              <Field label="Category name *">
                <input
                  className="input"
                  value={form.categoryName ?? ''}
                  onChange={(e) => setForm({ ...form, categoryName: e.target.value })}
                  required
                />
              </Field>
              <Field label="Description">
                <textarea
                  className="input"
                  rows={2}
                  value={form.description ?? ''}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </Field>
            </>
          )}
          <Field label="Status">
            <select
              className="input"
              value={form.status ?? 'active'}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function Actions({
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}: {
  canEdit: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  if (!canEdit && !canDelete) return <span className="text-slate-400">—</span>;
  return (
    <div className="flex gap-1.5">
      {canEdit && (
        <Button size="sm" variant="secondary" onClick={onEdit}>
          Edit
        </Button>
      )}
      {canDelete && (
        <Button size="sm" variant="ghost" onClick={onDelete}>
          Delete
        </Button>
      )}
    </div>
  );
}
