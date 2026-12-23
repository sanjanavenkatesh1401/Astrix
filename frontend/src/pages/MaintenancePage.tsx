import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, formatDate, formatMoney } from '../lib/api';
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

type Tab = 'maintenance' | 'warranties';
type ModalKind = 'createMaint' | 'editMaint' | 'createWarranty' | 'editWarranty' | null;

export default function MaintenancePage() {
  const { can } = useAuth();
  const canMaintenance = can('maintenance.read');
  const canWarranties = can('warranties.read');
  const [tab, setTab] = useState<Tab>(canMaintenance ? 'maintenance' : 'warranties');
  const [records, setRecords] = useState<T.Maintenance[]>([]);
  const [warranties, setWarranties] = useState<T.Warranty[]>([]);
  const [assets, setAssets] = useState<T.Asset[]>([]);
  const [employees, setEmployees] = useState<T.User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [modal, setModal] = useState<ModalKind>(null);
  const [selected, setSelected] = useState<any>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    try {
      if (can('assets.read')) {
        setAssets(await api<T.Asset[]>('/assets'));
      } else if (can('assignments.read')) {
        // Employees pick only from assets assigned to them.
        const own = await api<T.Assignment[]>('/assignments?status=Active');
        setAssets(
          own.map((a) => ({
            id: a.asset_id,
            asset_code: a.asset_code ?? '',
            asset_name: a.asset_name ?? '',
            category_id: null,
            status: 'assigned',
          })) as T.Asset[],
        );
      }
      if (canMaintenance) setRecords(await api<T.Maintenance[]>('/maintenance'));
      if (canWarranties) setWarranties(await api<T.Warranty[]>('/warranties'));
      if (can('users.read')) {
        const u = await api<T.User[]>('/users');
        setEmployees(u.filter((x) => x.status === 'active'));
      }
      setError('');
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load records');
    }
  }, [can, canMaintenance, canWarranties]);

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

  const openModal = (kind: ModalKind, row?: any) => {
    setFormError('');
    setNotice('');
    setSelected(row ?? null);
    if (kind === 'createMaint') {
      setForm({
        assetId: '',
        maintenanceType: 'Corrective',
        issueDescription: '',
        assignedTechnician: '',
        scheduledDate: '',
        maintenanceCost: '',
      });
    } else if (kind === 'editMaint' && row) {
      setForm({
        status: row.status,
        scheduledDate: row.scheduled_date ? String(row.scheduled_date).slice(0, 10) : '',
        completionDate: row.completion_date ? String(row.completion_date).slice(0, 10) : '',
        maintenanceCost: row.maintenance_cost ?? '',
        serviceReport: row.service_report ?? '',
        assignedTechnician: row.assigned_technician ?? '',
      });
    } else if (kind === 'createWarranty') {
      setForm({
        assetId: '',
        warrantyProvider: '',
        warrantyStartDate: '',
        warrantyEndDate: '',
        warrantyTerms: '',
      });
    } else if (kind === 'editWarranty' && row) {
      setForm({
        warrantyProvider: row.warranty_provider ?? '',
        warrantyEndDate: row.warranty_end_date ? String(row.warranty_end_date).slice(0, 10) : '',
        warrantyTerms: row.warranty_terms ?? '',
        status: row.status,
      });
    }
    setModal(kind);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (modal === 'createMaint') {
        await api('/maintenance', {
          method: 'POST',
          body: {
            assetId: form.assetId,
            maintenanceType: form.maintenanceType,
            issueDescription: form.issueDescription,
            assignedTechnician: form.assignedTechnician || null,
            scheduledDate: form.scheduledDate || null,
            maintenanceCost: form.maintenanceCost === '' ? null : Number(form.maintenanceCost),
          },
        });
        setNotice('Maintenance request created.');
      } else if (modal === 'editMaint' && selected) {
        await api(`/maintenance/${selected.id}`, {
          method: 'PUT',
          body: {
            status: form.status,
            scheduledDate: form.scheduledDate || null,
            completionDate: form.completionDate || null,
            maintenanceCost: form.maintenanceCost === '' ? null : Number(form.maintenanceCost),
            serviceReport: form.serviceReport || null,
            assignedTechnician: form.assignedTechnician || null,
          },
        });
        setNotice('Maintenance record updated.');
      } else if (modal === 'createWarranty') {
        await api('/warranties', {
          method: 'POST',
          body: {
            assetId: form.assetId,
            warrantyProvider: form.warrantyProvider || null,
            warrantyStartDate: form.warrantyStartDate || null,
            warrantyEndDate: form.warrantyEndDate,
            warrantyTerms: form.warrantyTerms || null,
          },
        });
        setNotice('Warranty recorded.');
      } else if (modal === 'editWarranty' && selected) {
        await api(`/warranties/${selected.id}`, {
          method: 'PUT',
          body: {
            warrantyProvider: form.warrantyProvider || null,
            warrantyEndDate: form.warrantyEndDate,
            warrantyTerms: form.warrantyTerms || null,
            status: form.status,
          },
        });
        setNotice('Warranty updated.');
      }
      setModal(null);
      await load();
    } catch (err: any) {
      setFormError(err?.message ?? 'Action failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={can('warranties.read') ? 'Maintenance & Warranty' : 'Maintenance'}
        subtitle={
          can('maintenance.update')
            ? 'Track maintenance requests and asset warranty coverage.'
            : 'Raise and track maintenance requests for your assigned assets.'
        }
        actions={
          tab === 'maintenance' && can('maintenance.create') ? (
            <Button onClick={() => openModal('createMaint')}>+ New Maintenance Request</Button>
          ) : tab === 'warranties' && can('warranties.create') ? (
            <Button onClick={() => openModal('createWarranty')}>+ Add Warranty</Button>
          ) : undefined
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

      <div className="mb-4 flex flex-wrap gap-2">
        {canMaintenance && (
          <button
            type="button"
            onClick={() => setTab('maintenance')}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${
              tab === 'maintenance'
                ? 'bg-brand-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600'
            }`}
          >
            Maintenance ({records.length})
          </button>
        )}
        {canWarranties && (
          <button
            type="button"
            onClick={() => setTab('warranties')}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${
              tab === 'warranties'
                ? 'bg-brand-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600'
            }`}
          >
            Warranties ({warranties.length})
          </button>
        )}
      </div>

      {loading ? (
        <Loading />
      ) : tab === 'maintenance' ? (
        <div className="table-wrap">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Asset</th>
                <th className="th">Type</th>
                <th className="th">Issue</th>
                <th className="th">Technician</th>
                <th className="th">Scheduled</th>
                <th className="th">Cost</th>
                <th className="th">Status</th>
                <th className="th">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.length === 0 && <EmptyState message="No maintenance records." />}
              {records.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="td">
                    <div className="font-medium text-slate-800">{m.asset_name}</div>
                    <div className="font-mono text-xs text-slate-400">{m.asset_code}</div>
                  </td>
                  <td className="td">{m.maintenance_type}</td>
                  <td className="td max-w-[220px] truncate" title={m.issue_description}>
                    {m.issue_description}
                  </td>
                  <td className="td">{m.technician_name ?? '—'}</td>
                  <td className="td">{formatDate(m.scheduled_date)}</td>
                  <td className="td">{formatMoney(m.maintenance_cost)}</td>
                  <td className="td">
                    <Badge value={m.status} />
                  </td>
                  <td className="td">
                    {can('maintenance.update') && (
                      <Button size="sm" variant="secondary" onClick={() => openModal('editMaint', m)}>
                        Update
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Asset</th>
                <th className="th">Provider</th>
                <th className="th">Start</th>
                <th className="th">End</th>
                <th className="th">Days left</th>
                <th className="th">Status</th>
                <th className="th">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {warranties.length === 0 && <EmptyState message="No warranty records." />}
              {warranties.map((w) => (
                <tr key={w.id} className="hover:bg-slate-50/70">
                  <td className="td">
                    <div className="font-medium text-slate-800">{w.asset_name}</div>
                    <div className="font-mono text-xs text-slate-400">{w.asset_code}</div>
                  </td>
                  <td className="td">{w.warranty_provider ?? '—'}</td>
                  <td className="td">{formatDate(w.warranty_start_date)}</td>
                  <td className="td">{formatDate(w.warranty_end_date)}</td>
                  <td className="td">{w.days_remaining ?? '—'}</td>
                  <td className="td">
                    <Badge value={w.status} />
                  </td>
                  <td className="td">
                    {can('warranties.update') && (
                      <Button size="sm" variant="secondary" onClick={() => openModal('editWarranty', w)}>
                        Edit
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modal === 'createMaint'}
        title="New Maintenance Request"
        onClose={() => setModal(null)}
      >
        <form onSubmit={submit} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
                      <Field label="Asset *" hint={can('assets.read') ? undefined : 'Only assets assigned to you are listed'}>
            <select
              className="input"
              value={form.assetId ?? ''}
              onChange={(e) => setForm({ ...form, assetId: e.target.value })}
              required
            >
              <option value="">Select asset</option>
              {assets
                .filter((a) => a.status !== 'retired')
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.asset_code} — {a.asset_name}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Maintenance type *">
            <select
              className="input"
              value={form.maintenanceType ?? 'Corrective'}
              onChange={(e) => setForm({ ...form, maintenanceType: e.target.value })}
            >
              <option value="Corrective">Corrective</option>
              <option value="Preventive">Preventive</option>
            </select>
          </Field>
          <Field label="Issue description *">
            <textarea
              className="input"
              rows={3}
              value={form.issueDescription ?? ''}
              onChange={(e) => setForm({ ...form, issueDescription: e.target.value })}
              required
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            {can('users.read') && (
              <Field label="Assign technician">
                <select
                  className="input"
                  value={form.assignedTechnician ?? ''}
                  onChange={(e) => setForm({ ...form, assignedTechnician: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {employees.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Scheduled date">
              <input
                className="input"
                type="date"
                value={form.scheduledDate ?? ''}
                onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })}
              />
            </Field>
            <Field label="Estimated cost">
              <input
                className="input"
                type="number"
                min="0"
                step="0.01"
                value={form.maintenanceCost ?? ''}
                onChange={(e) => setForm({ ...form, maintenanceCost: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Submitting...' : 'Submit request'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={modal === 'editMaint'}
        title="Update Maintenance"
        onClose={() => setModal(null)}
      >
        <form onSubmit={submit} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Status *">
              <select
                className="input"
                value={form.status ?? 'Open'}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </Field>
            <Field label="Cost">
              <input
                className="input"
                type="number"
                min="0"
                step="0.01"
                value={form.maintenanceCost ?? ''}
                onChange={(e) => setForm({ ...form, maintenanceCost: e.target.value })}
              />
            </Field>
            <Field label="Scheduled date">
              <input
                className="input"
                type="date"
                value={form.scheduledDate ?? ''}
                onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })}
              />
            </Field>
            <Field label="Completion date">
              <input
                className="input"
                type="date"
                value={form.completionDate ?? ''}
                onChange={(e) => setForm({ ...form, completionDate: e.target.value })}
              />
            </Field>
          </div>
          {can('users.read') && (
            <Field label="Assign technician">
              <select
                className="input"
                value={form.assignedTechnician ?? ''}
                onChange={(e) => setForm({ ...form, assignedTechnician: e.target.value })}
              >
                <option value="">Unassigned</option>
                {employees.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Service report">
            <textarea
              className="input"
              rows={3}
              value={form.serviceReport ?? ''}
              onChange={(e) => setForm({ ...form, serviceReport: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save changes'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={modal === 'createWarranty'}
        title="Add Warranty"
        onClose={() => setModal(null)}
      >
        <form onSubmit={submit} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
          <Field label="Asset *">
            <select
              className="input"
              value={form.assetId ?? ''}
              onChange={(e) => setForm({ ...form, assetId: e.target.value })}
              required
            >
              <option value="">Select asset</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.asset_code} — {a.asset_name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Warranty provider">
            <input
              className="input"
              value={form.warrantyProvider ?? ''}
              onChange={(e) => setForm({ ...form, warrantyProvider: e.target.value })}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start date">
              <input
                className="input"
                type="date"
                value={form.warrantyStartDate ?? ''}
                onChange={(e) => setForm({ ...form, warrantyStartDate: e.target.value })}
              />
            </Field>
            <Field label="End date *">
              <input
                className="input"
                type="date"
                value={form.warrantyEndDate ?? ''}
                onChange={(e) => setForm({ ...form, warrantyEndDate: e.target.value })}
                required
              />
            </Field>
          </div>
          <Field label="Warranty terms">
            <textarea
              className="input"
              rows={2}
              value={form.warrantyTerms ?? ''}
              onChange={(e) => setForm({ ...form, warrantyTerms: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save warranty'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={modal === 'editWarranty'}
        title="Edit Warranty"
        onClose={() => setModal(null)}
      >
        <form onSubmit={submit} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
          <Field label="Warranty provider">
            <input
              className="input"
              value={form.warrantyProvider ?? ''}
              onChange={(e) => setForm({ ...form, warrantyProvider: e.target.value })}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="End date *">
              <input
                className="input"
                type="date"
                value={form.warrantyEndDate ?? ''}
                onChange={(e) => setForm({ ...form, warrantyEndDate: e.target.value })}
                required
              />
            </Field>
            <Field label="Status">
              <select
                className="input"
                value={form.status ?? 'Active'}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="Active">Active</option>
                <option value="Expired">Expired</option>
                <option value="Void">Void</option>
              </select>
            </Field>
          </div>
          <Field label="Warranty terms">
            <textarea
              className="input"
              rows={2}
              value={form.warrantyTerms ?? ''}
              onChange={(e) => setForm({ ...form, warrantyTerms: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save changes'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
