import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, formatDate, formatMoney } from '../lib/api';
import * as T from '../lib/types';
import { useAuth } from '../context/AuthContext';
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

type ActionModal = 'create' | 'edit' | 'assign' | 'transfer' | 'return' | null;

export default function AssetsPage() {
  const { can } = useAuth();
  const [assets, setAssets] = useState<T.Asset[]>([]);
  const [categories, setCategories] = useState<T.Category[]>([]);
  const [employees, setEmployees] = useState<T.User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const [detail, setDetail] = useState<T.Asset | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [modal, setModal] = useState<ActionModal>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  const canAssign = can('assignments.create');
  const canTransfer = can('assignments.transfer');
  const canReturn = can('assignments.return');
  const canReadUsers = can('users.read');

  const loadAssets = useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (statusFilter) params.set('status', statusFilter);
    if (categoryFilter) params.set('categoryId', categoryFilter);
    const query = params.toString();
    return api<T.Asset[]>(`/assets${query ? `?${query}` : ''}`);
  }, [search, statusFilter, categoryFilter]);

  const refresh = useCallback(async () => {
    try {
      const [assetList, catList] = await Promise.all([
        loadAssets(),
        api<T.Category[]>('/master-data/categories'),
      ]);
      setAssets(assetList);
      setCategories(catList);
      setError('');
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load assets');
    }
  }, [loadAssets]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    refresh().finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (!canReadUsers) return;
    api<T.User[]>('/users')
      .then((list) => setEmployees(list.filter((u) => u.status === 'active')))
      .catch(() => undefined);
  }, [canReadUsers]);

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    setDetail(null);
    try {
      const data = await api<T.Asset>(`/assets/${id}`);
      setDetail(data);
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load asset');
    } finally {
      setDetailLoading(false);
    }
  };

  const openModal = (kind: ActionModal, asset?: T.Asset) => {
    setFormError('');
    setNotice('');
    if (kind === 'create') {
      setForm({
        assetName: '',
        categoryId: '',
        serialNumber: '',
        model: '',
        purchaseDate: '',
        purchaseCost: '',
        currency: 'INR',
        description: '',
      });
    } else if (kind === 'edit' && asset) {
      setForm({
        assetName: asset.asset_name,
        categoryId: asset.category_id ?? '',
        serialNumber: asset.serial_number ?? '',
        model: asset.model ?? '',
        purchaseDate: asset.purchase_date ? String(asset.purchase_date).slice(0, 10) : '',
        purchaseCost: asset.purchase_cost ?? '',
        currency: asset.currency ?? 'INR',
        description: asset.description ?? '',
        status: asset.status,
      });
    } else if (kind === 'assign') {
      setForm({
        employeeId: '',
        expectedReturnDate: '',
        conditionAtAllocation: '',
        accessoriesIssued: '',
        allocationRemarks: '',
      });
    } else if (kind === 'transfer') {
      setForm({ toEmployeeId: '', reason: '' });
    } else if (kind === 'return') {
      setForm({ condition: '', remarks: '' });
    }
    setModal(kind);
  };

  const closeModal = () => {
    setModal(null);
    setFormError('');
  };

  const submitModal = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      if (modal === 'create') {
        const body: any = {
          assetName: form.assetName,
          serialNumber: form.serialNumber || null,
          model: form.model || null,
          purchaseDate: form.purchaseDate || null,
          purchaseCost: form.purchaseCost === '' ? null : Number(form.purchaseCost),
          currency: form.currency || null,
          description: form.description || null,
        };
        if (form.categoryId) body.categoryId = form.categoryId;
        const res = await api('/assets', { method: 'POST', body });
        setNotice(`Asset registered with ID ${res.assetCode}.`);
        closeModal();
        await refresh();
      } else if (modal === 'edit' && detail) {
        const body: any = {
          assetName: form.assetName,
          serialNumber: form.serialNumber || null,
          model: form.model || null,
          purchaseDate: form.purchaseDate || null,
          purchaseCost: form.purchaseCost === '' ? null : Number(form.purchaseCost),
          currency: form.currency || null,
          description: form.description || null,
          status: form.status,
          categoryId: form.categoryId || null,
        };
        await api(`/assets/${detail.id}`, { method: 'PUT', body });
        closeModal();
        await refresh();
        await openDetail(detail.id);
      } else if (modal === 'assign' && detail) {
        const body: any = {
          assetId: detail.id,
          employeeId: form.employeeId,
          expectedReturnDate: form.expectedReturnDate || null,
          conditionAtAllocation: form.conditionAtAllocation || null,
          accessoriesIssued: form.accessoriesIssued || null,
          allocationRemarks: form.allocationRemarks || null,
        };
        const res = await api('/assignments', { method: 'POST', body });
        setNotice(`Asset assigned. Allocation number ${res.allocationNumber}.`);
        closeModal();
        await refresh();
        await openDetail(detail.id);
      } else if (modal === 'transfer' && detail?.active_assignment_id) {
        const res = await api(`/assignments/${detail.active_assignment_id}/transfer`, {
          method: 'POST',
          body: { toEmployeeId: form.toEmployeeId, reason: form.reason },
        });
        setNotice(`Asset transferred. New allocation number ${res.allocationNumber}.`);
        closeModal();
        await refresh();
        await openDetail(detail.id);
      } else if (modal === 'return' && detail?.active_assignment_id) {
        await api(`/assignments/${detail.active_assignment_id}/return`, {
          method: 'POST',
          body: { condition: form.condition || null, remarks: form.remarks || null },
        });
        setNotice('Asset returned and is available again.');
        closeModal();
        await refresh();
        await openDetail(detail.id);
      }
    } catch (err: any) {
      setFormError(err?.message ?? 'Action failed');
    } finally {
      setSaving(false);
    }
  };

  const retire = async (asset: T.Asset) => {
    if (!window.confirm(`Retire asset ${asset.asset_code} (${asset.asset_name})?`)) return;
    try {
      await api(`/assets/${asset.id}`, { method: 'DELETE' });
      setNotice(`Asset ${asset.asset_code} retired.`);
      await refresh();
      if (detail?.id === asset.id) await openDetail(asset.id);
    } catch (err: any) {
      setError(err?.message ?? 'Failed to retire asset');
    }
  };

  return (
    <div>
      <PageHeader
        title="Assets"
        subtitle="Register assets, track status and manage assignments."
        actions={
          can('assets.create') && (
            <Button onClick={() => openModal('create')}>+ Register Asset</Button>
          )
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

      <Card className="mb-4 !p-3">
        <div className="grid gap-3 sm:grid-cols-4">
          <input
            className="input sm:col-span-2"
            placeholder="Search by asset ID, name, serial or model..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="available">Available</option>
            <option value="assigned">Assigned</option>
            <option value="maintenance">Maintenance</option>
            <option value="retired">Retired</option>
            <option value="disposed">Disposed</option>
            <option value="lost">Lost</option>
          </select>
          <select
            className="input"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.category_name}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {loading ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Asset ID</th>
                <th className="th">Name</th>
                <th className="th">Category</th>
                <th className="th">Serial / Model</th>
                <th className="th">Status</th>
                <th className="th">Assigned To</th>
                <th className="th">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assets.length === 0 && <EmptyState message="No assets found." />}
              {assets.map((asset) => (
                <tr key={asset.id} className="hover:bg-slate-50/70">
                  <td className="td font-mono text-xs font-semibold text-brand-700">
                    {asset.asset_code}
                  </td>
                  <td className="td font-medium text-slate-800">{asset.asset_name}</td>
                  <td className="td">{asset.category_name ?? '—'}</td>
                  <td className="td">
                    <div>{asset.serial_number ?? '—'}</div>
                    <div className="text-xs text-slate-400">{asset.model ?? ''}</div>
                  </td>
                  <td className="td">
                    <Badge value={asset.status} />
                  </td>
                  <td className="td">{asset.assigned_to_name ?? '—'}</td>
                  <td className="td">
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => openDetail(asset.id)}>
                        View
                      </Button>
                      {can('assets.delete') && asset.status !== 'retired' && (
                        <Button size="sm" variant="ghost" onClick={() => retire(asset)}>
                          Retire
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Asset detail */}
      {(detail || detailLoading) && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
          <div className="h-full w-full max-w-2xl overflow-y-auto bg-slate-50 shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
              <div>
                <div className="font-mono text-xs font-semibold text-brand-700">
                  {detail?.asset_code ?? 'Loading...'}
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  {detail?.asset_name ?? ''}
                </h2>
              </div>
              <button
                type="button"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
                onClick={() => setDetail(null)}
                aria-label="Close details"
              >
                ✕
              </button>
            </div>

            {detailLoading || !detail ? (
              <Loading />
            ) : (
              <div className="space-y-5 p-5">
                <Card>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <Badge value={detail.status} />
                    <div className="flex flex-wrap gap-2">
                      {can('assets.update') && (
                        <Button size="sm" variant="secondary" onClick={() => openModal('edit', detail)}>
                          Edit
                        </Button>
                      )}
                      {canAssign && detail.status === 'available' && (
                        <Button size="sm" onClick={() => openModal('assign')}>
                          Assign
                        </Button>
                      )}
                      {canTransfer && detail.active_assignment_id && (
                        <Button size="sm" variant="secondary" onClick={() => openModal('transfer')}>
                          Transfer
                        </Button>
                      )}
                      {canReturn && detail.active_assignment_id && (
                        <Button size="sm" variant="success" onClick={() => openModal('return')}>
                          Return
                        </Button>
                      )}
                    </div>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    <div>
                      <dt className="text-xs text-slate-400">Category</dt>
                      <dd className="font-medium text-slate-700">{detail.category_name ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-400">Serial number</dt>
                      <dd className="font-medium text-slate-700">{detail.serial_number ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-400">Model</dt>
                      <dd className="font-medium text-slate-700">{detail.model ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-400">Purchase date</dt>
                      <dd className="font-medium text-slate-700">{formatDate(detail.purchase_date)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-400">Purchase cost</dt>
                      <dd className="font-medium text-slate-700">
                        {formatMoney(detail.purchase_cost, detail.currency)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-400">Assigned to</dt>
                      <dd className="font-medium text-slate-700">
                        {detail.assigned_to_name ?? '—'}
                        {detail.allocation_number ? ` (${detail.allocation_number})` : ''}
                      </dd>
                    </div>
                    {detail.description && (
                      <div className="col-span-2">
                        <dt className="text-xs text-slate-400">Description</dt>
                        <dd className="text-slate-700">{detail.description}</dd>
                      </div>
                    )}
                  </dl>
                </Card>

                <Card>
                  <h3 className="mb-3 text-sm font-semibold text-slate-700">
                    Assignment history
                  </h3>
                  {(detail.assignmentHistory ?? []).length === 0 ? (
                    <p className="text-sm text-slate-400">No assignments yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {(detail.assignmentHistory ?? []).map((a) => (
                        <div
                          key={a.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm"
                        >
                          <div>
                            <div className="font-medium text-slate-700">
                              {a.employee_name}{' '}
                              <span className="font-mono text-xs text-slate-400">
                                {a.allocation_number}
                              </span>
                            </div>
                            <div className="text-xs text-slate-400">
                              {formatDate(a.allocation_date)} →{' '}
                              {a.returned_date ? formatDate(a.returned_date) : 'Present'}
                              {a.department_name ? ` · ${a.department_name}` : ''}
                            </div>
                          </div>
                          <Badge value={a.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card>
                  <h3 className="mb-3 text-sm font-semibold text-slate-700">
                    Maintenance records
                  </h3>
                  {(detail.maintenanceRecords ?? []).length === 0 ? (
                    <p className="text-sm text-slate-400">No maintenance records.</p>
                  ) : (
                    <div className="space-y-2">
                      {(detail.maintenanceRecords ?? []).map((m) => (
                        <div
                          key={m.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm"
                        >
                          <div>
                            <div className="font-medium text-slate-700">
                              {m.maintenance_type}: {m.issue_description}
                            </div>
                            <div className="text-xs text-slate-400">
                              {formatDate(m.request_date)} · {formatMoney(m.maintenance_cost)}
                            </div>
                          </div>
                          <Badge value={m.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card>
                  <h3 className="mb-3 text-sm font-semibold text-slate-700">Warranties</h3>
                  {(detail.warranties ?? []).length === 0 ? (
                    <p className="text-sm text-slate-400">No warranty records.</p>
                  ) : (
                    <div className="space-y-2">
                      {(detail.warranties ?? []).map((w) => (
                        <div
                          key={w.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm"
                        >
                          <div>
                            <div className="font-medium text-slate-700">
                              {w.warranty_provider ?? 'Warranty'}
                            </div>
                            <div className="text-xs text-slate-400">
                              {formatDate(w.warranty_start_date)} → {formatDate(w.warranty_end_date)}
                            </div>
                          </div>
                          <Badge value={w.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create / Edit modal */}
      <Modal
        open={modal === 'create' || modal === 'edit'}
        title={modal === 'create' ? 'Register Asset' : 'Edit Asset'}
        onClose={closeModal}
      >
        <form onSubmit={submitModal} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
          <Field label="Asset name *">
            <input
              className="input"
              value={form.assetName ?? ''}
              onChange={(e) => setForm({ ...form, assetName: e.target.value })}
              required
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category">
              <select
                className="input"
                value={form.categoryId ?? ''}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.category_name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Serial number">
              <input
                className="input"
                value={form.serialNumber ?? ''}
                onChange={(e) => setForm({ ...form, serialNumber: e.target.value })}
              />
            </Field>
            <Field label="Model">
              <input
                className="input"
                value={form.model ?? ''}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
              />
            </Field>
            <Field label="Purchase date">
              <input
                className="input"
                type="date"
                value={form.purchaseDate ?? ''}
                onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
              />
            </Field>
            <Field label="Purchase cost">
              <input
                className="input"
                type="number"
                min="0"
                step="0.01"
                value={form.purchaseCost ?? ''}
                onChange={(e) => setForm({ ...form, purchaseCost: e.target.value })}
              />
            </Field>
            <Field label="Currency">
              <input
                className="input"
                value={form.currency ?? ''}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
              />
            </Field>
            {modal === 'edit' && (
              <Field label="Status">
                <select
                  className="input"
                  value={form.status ?? 'available'}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="available">Available</option>
                  <option value="assigned">Assigned</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="retired">Retired</option>
                  <option value="disposed">Disposed</option>
                  <option value="lost">Lost</option>
                </select>
              </Field>
            )}
          </div>
          <Field label="Description">
            <textarea
              className="input"
              rows={3}
              value={form.description ?? ''}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : modal === 'create' ? 'Register' : 'Save changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign modal */}
      <Modal open={modal === 'assign'} title="Assign Asset" onClose={closeModal}>
        <form onSubmit={submitModal} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
          <Field label="Assign to employee *">
            <select
              className="input"
              value={form.employeeId ?? ''}
              onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
              required
            >
              <option value="">Select employee</option>
              {employees.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} — {u.email}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Expected return date">
            <input
              className="input"
              type="date"
              value={form.expectedReturnDate ?? ''}
              onChange={(e) => setForm({ ...form, expectedReturnDate: e.target.value })}
            />
          </Field>
          <Field label="Condition at allocation">
            <input
              className="input"
              value={form.conditionAtAllocation ?? ''}
              onChange={(e) => setForm({ ...form, conditionAtAllocation: e.target.value })}
              placeholder="Good / New / Used"
            />
          </Field>
          <Field label="Accessories issued">
            <input
              className="input"
              value={form.accessoriesIssued ?? ''}
              onChange={(e) => setForm({ ...form, accessoriesIssued: e.target.value })}
              placeholder="Charger, bag..."
            />
          </Field>
          <Field label="Remarks">
            <textarea
              className="input"
              rows={2}
              value={form.allocationRemarks ?? ''}
              onChange={(e) => setForm({ ...form, allocationRemarks: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Assigning...' : 'Assign asset'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Transfer modal */}
      <Modal open={modal === 'transfer'} title="Transfer Asset" onClose={closeModal}>
        <form onSubmit={submitModal} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
          {detail?.assigned_to_name && (
            <Alert kind="info">Currently assigned to {detail.assigned_to_name}.</Alert>
          )}
          <Field label="Transfer to employee *">
            <select
              className="input"
              value={form.toEmployeeId ?? ''}
              onChange={(e) => setForm({ ...form, toEmployeeId: e.target.value })}
              required
            >
              <option value="">Select employee</option>
              {employees
                .filter((u) => u.id !== detail?.assigned_to_id)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} — {u.email}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Reason *">
            <textarea
              className="input"
              rows={2}
              value={form.reason ?? ''}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Transferring...' : 'Transfer asset'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Return modal */}
      <Modal open={modal === 'return'} title="Return Asset" onClose={closeModal}>
        <form onSubmit={submitModal} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
          <Field label="Condition on return">
            <input
              className="input"
              value={form.condition ?? ''}
              onChange={(e) => setForm({ ...form, condition: e.target.value })}
              placeholder="Good / Damaged"
            />
          </Field>
          <Field label="Remarks">
            <textarea
              className="input"
              rows={2}
              value={form.remarks ?? ''}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" variant="success" disabled={saving}>
              {saving ? 'Returning...' : 'Confirm return'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
