import { useCallback, useEffect, useState } from 'react';
import { api, formatDateTime } from '../lib/api';
import * as T from '../lib/types';
import { Alert, EmptyState, Loading, PageHeader } from '../components/ui';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<T.AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: '200' });
      if (moduleFilter) params.set('module', moduleFilter);
      const rows = await api<T.AuditLog[]>(`/audit-logs?${params.toString()}`);
      setLogs(rows);
      setError('');
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load audit logs');
    }
  }, [moduleFilter]);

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

  const modules = Array.from(new Set(logs.map((l) => l.module))).sort();
  const filtered = logs.filter((l) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      l.action.toLowerCase().includes(q) ||
      l.module.toLowerCase().includes(q) ||
      (l.user_name ?? '').toLowerCase().includes(q) ||
      (l.user_email ?? '').toLowerCase().includes(q) ||
      (l.record_id ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <PageHeader
        title="Audit Logs"
        subtitle="Append-only record of all changes in the organization."
      />

      {error && (
        <div className="mb-4">
          <Alert kind="error">{error}</Alert>
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-3">
        <input
          className="input w-64"
          placeholder="Search user, action, record ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="input w-48"
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
        >
          <option value="">All modules</option>
          {modules.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Time</th>
                <th className="th">User</th>
                <th className="th">Module</th>
                <th className="th">Action</th>
                <th className="th">Record</th>
                <th className="th">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 && <EmptyState message="No audit log entries." />}
              {filtered.map((log) => (
                <tr key={log.id} className="align-top hover:bg-slate-50/70">
                  <td className="td text-xs">{formatDateTime(log.timestamp)}</td>
                  <td className="td">
                    <div className="font-medium text-slate-700">{log.user_name ?? 'System'}</div>
                    <div className="text-xs text-slate-400">{log.user_email ?? ''}</div>
                  </td>
                  <td className="td">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {log.module}
                    </span>
                  </td>
                  <td className="td font-medium text-slate-700">{log.action}</td>
                  <td className="td font-mono text-xs text-slate-400">
                    {log.record_id ? log.record_id.slice(0, 8) : '—'}
                  </td>
                  <td className="td max-w-[320px] whitespace-normal">
                    {log.new_values ? (
                      <details>
                        <summary className="cursor-pointer text-xs text-brand-600">
                          View values
                        </summary>
                        <pre className="mt-1 max-h-40 overflow-auto rounded bg-slate-50 p-2 text-[10px] text-slate-600">
                          {JSON.stringify(log.new_values, null, 2)}
                        </pre>
                      </details>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
