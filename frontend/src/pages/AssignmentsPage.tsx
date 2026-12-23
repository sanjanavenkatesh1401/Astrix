import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, formatDate } from '../lib/api';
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

export default function AssignmentsPage() {
  const { can, canAny } = useAuth();
  const isManager = canAny('assignments.create', 'assignments.transfer', 'assignments.return');
  const [assignments, setAssignments] = useState<T.Assignment[]>([]);
  const [employees, setEmployees] = useState<T.User[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<T.Assignment | null>(null);
  const [modal, setModal] = useState<'return' | 'transfer' | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [detail, setDetail] = useState<{ assignment: any; asset: any } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const load = useCallback(async () => {
    const query = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
    try {
      const rows = await api<T.Assignment[]>(`/assignments${query}`);
      setAssignments(rows);
      setError('');
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load assignments');
    }
  }, [statusFilter]);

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

  useEffect(() => {
    if (!can('users.read')) return;
    api<T.User[]>('/users')
      .then((list) => setEmployees(list.filter((u) => u.status === 'active')))
      .catch(() => undefined);
  }, [can]);

  const openDetails = async (row: T.Assignment) => {
    setDetail(null);
    setDetailError('');
    setDetailLoading(true);
    try {
      const res = await api<{ assignment: any; asset: any }>(`/assignments/${row.id}/asset`);
      setDetail(res);
    } catch (err: any) {
      setDetailError(err?.message ?? 'Failed to load asset details');
    } finally {
      setDetailLoading(false);
    }
  };

  const openModal = (kind: 'return' | 'transfer', row: T.Assignment) => {
    setSelected(row);
    setFormError('');
    setNotice('');
    setForm(kind === 'return' ? { condition: '', remarks: '' } : { toEmployeeId: '', reason: '' });
    setModal(kind);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setFormError('');
    try {
      if (modal === 'return') {
        await api(`/assignments/${selected.id}/return`, {
          method: 'POST',
          body: { condition: form.condition || null, remarks: form.remarks || null },
        });
        setNotice(`Asset ${selected.asset_code ?? ''} returned.`);
      } else if (modal === 'transfer') {
        const res = await api(`/assignments/${selected.id}/transfer`, {
          method: 'POST',
          body: { toEmployeeId: form.toEmployeeId, reason: form.reason },
        });
        setNotice(`Asset transferred. New allocation ${res.allocationNumber}.`);
      }
      setModal(null);
      setSelected(null);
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
        title={isManager ? 'Assignments' : 'My Assignments'}
        subtitle={
          isManager
            ? 'Track asset allocation, transfers and returns.'
            : 'View assets assigned to you and your assignment details.'
        }
        actions={
          <select
            className="input w-44"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="Active">Active</option>
            <option value="Returned">Returned</option>
            <option value="Transferred">Transferred</option>
          </select>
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
                <th className="th">Allocation #</th>
                <th className="th">Asset</th>
                <th className="th">Employee</th>
                <th className="th">Department</th>
                <th className="th">Allocated</th>
                <th className="th">Expected return</th>
                <th className="th">Status</th>
                <th className="th">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assignments.length === 0 && <EmptyState message="No assignments found." />}
              {assignments.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/70">
                  <td className="td font-mono text-xs font-semibold text-brand-700">
                    {a.allocation_number}
                  </td>
                  <td className="td">
                    <div className="font-medium text-slate-800">{a.asset_name}</div>
                    <div className="font-mono text-xs text-slate-400">{a.asset_code}</div>
                  </td>
                  <td className="td">
                    <div>{a.employee_name}</div>
                    <div className="text-xs text-slate-400">{a.employee_email}</div>
                  </td>
                  <td className="td">{a.department_name ?? '—'}</td>
                  <td className="td">{formatDate(a.allocation_date)}</td>
                  <td className="td">{formatDate(a.expected_return_date)}</td>
                  <td className="td">
                    <Badge value={a.status} />
                  </td>
                  <td className="td">
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => openDetails(a)}>
                        Details
                      </Button>
                      {a.status === 'Active' && can('assignments.transfer') && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openModal('transfer', a)}
                          >
                            Transfer
                          </Button>
                        )}
                      {a.status === 'Active' && can('assignments.return') && (
                        <Button size="sm" variant="success" onClick={() => openModal('return', a)}>
                          Return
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

      <Modal
        open={detailLoading || detail !== null || detailError !== ''}
        title="Asset Details"
        onClose={() => {
          setDetail(null);
          setDetailError('');
        }}
        wide
      >
        {detailLoading && <Loading label="Loading asset details..." />}
        {detailError && <Alert kind="error">{detailError}</Alert>}
        {detail && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="!p-4 text-sm">
              <h3 className="mb-3 text-sm font-semibold text-slate-700">Asset</h3>
              {[
                ['Asset ID', detail.asset.asset_code],
                ['Name', detail.asset.asset_name],
                ['Category', detail.asset.category_name ?? '—'],
                ['Status', detail.asset.asset_status ?? detail.asset.status],
                ['Serial number', detail.asset.serial_number ?? '—'],
                ['Model', detail.asset.model ?? '—'],
                ['Description', detail.asset.description ?? '—'],
                ['Purchase date', formatDate(detail.asset.purchase_date)],
              ].map(([label, value]) => (
                <div key={String(label)} className="flex justify-between gap-3 py-1">
                  <span className="text-slate-500">{label}</span>
                  <span className="text-right font-medium text-slate-800">{String(value)}</span>
                </div>
              ))}
            </Card>
            <Card className="!p-4 text-sm">
              <h3 className="mb-3 text-sm font-semibold text-slate-700">Assignment</h3>
              {[
                ['Allocation number', detail.assignment.allocation_number],
                ['Assigned to', detail.assignment.employee_name],
                ['Department', detail.assignment.department_name ?? '—'],
                ['Allocated on', formatDate(detail.assignment.allocation_date)],
                ['Expected return', formatDate(detail.assignment.expected_return_date)],
                ['Accessories', detail.assignment.accessories_issued ?? '—'],
                ['Remarks', detail.assignment.allocation_remarks ?? '—'],
                ['Status', detail.assignment.status],
              ].map(([label, value]) => (
                <div key={String(label)} className="flex justify-between gap-3 py-1">
                  <span className="text-slate-500">{label}</span>
                  <span className="text-right font-medium text-slate-800">{String(value)}</span>
                </div>
              ))}
            </Card>
          </div>
        )}
      </Modal>

      <Modal
        open={modal === 'return'}
        title="Return Asset"
        onClose={() => setModal(null)}
      >
        <form onSubmit={submit} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
          {selected && (
            <Card className="!p-3 text-sm">
              <div className="font-medium text-slate-700">{selected.asset_name}</div>
              <div className="text-xs text-slate-400">
                {selected.asset_code} · {selected.employee_name}
              </div>
            </Card>
          )}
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
            <Button type="button" variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="success" disabled={saving}>
              {saving ? 'Returning...' : 'Confirm return'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={modal === 'transfer'}
        title="Transfer Asset"
        onClose={() => setModal(null)}
      >
        <form onSubmit={submit} className="space-y-4">
          {formError && <Alert kind="error">{formError}</Alert>}
          {selected && (
            <Card className="!p-3 text-sm">
              <div className="font-medium text-slate-700">{selected.asset_name}</div>
              <div className="text-xs text-slate-400">
                {selected.asset_code} · currently with {selected.employee_name}
              </div>
            </Card>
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
                .filter((u) => u.id !== selected?.employee_id)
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
            <Button type="button" variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Transferring...' : 'Transfer asset'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
