import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, formatDate, formatDateTime } from '../lib/api';
import { Alert, Badge, Button, Card, Loading, PageHeader } from '../components/ui';
import { useAuth } from '../context/AuthContext';

function StatCard({
  label,
  value,
  tone = 'brand',
}: {
  label: string;
  value: number | string;
  tone?: 'brand' | 'emerald' | 'amber' | 'sky' | 'rose' | 'violet';
}) {
  const tones: Record<string, string> = {
    brand: 'bg-brand-50 text-brand-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    sky: 'bg-sky-50 text-sky-700',
    rose: 'bg-rose-50 text-rose-700',
    violet: 'bg-violet-50 text-violet-700',
  };
  return (
    <Card className="!p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div className="text-2xl font-bold text-slate-900">{value}</div>
        <div className={`h-2 w-10 rounded-full ${tones[tone]}`} />
      </div>
    </Card>
  );
}

function QuickLink({
  title,
  text,
  buttonLabel,
  onClick,
}: {
  title: string;
  text: string;
  buttonLabel: string;
  onClick: () => void;
}) {
  return (
    <Card className="!p-4">
      <div className="text-sm font-semibold text-slate-800">{title}</div>
      <p className="mt-1 text-xs text-slate-500">{text}</p>
      <Button size="sm" variant="secondary" className="mt-3" onClick={onClick}>
        {buttonLabel}
      </Button>
    </Card>
  );
}

export default function DashboardPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api('/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err?.message ?? 'Failed to load dashboard');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <Loading label="Loading dashboard..." />;
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!data) return null;

  const usage = data.usage ?? {};
  const isAdmin = data.scope === 'admin';
  const profile = data.profile ?? {};
  const isAssignmentManager = can('assignments.create') || can('assignments.transfer');
  const maxStatus = Math.max(
    1,
    ...(data.assetsByStatus ?? []).map((s: any) => Number(s.count)),
  );

  return (
    <div>
      <PageHeader
        title={isAdmin ? 'Admin Dashboard' : 'Dashboard'}
        subtitle={`${data.organizationName} · ${data.roles?.join(', ')}`}
        actions={
          <>
            {can('users.read') && (
              <Button onClick={() => navigate('/users')}>Manage Users</Button>
            )}
            {can('audit_logs.read') && (
              <Button variant="secondary" onClick={() => navigate('/audit-logs')}>
                Audit Logs
              </Button>
            )}
          </>
        }
      />

      <Card className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              My profile
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900">{profile.name}</div>
            <div className="text-sm text-slate-500">{profile.email}</div>
          </div>
          <div className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
            <div>
              <span className="text-slate-500">Department: </span>
              <span className="font-medium text-slate-800">{profile.departmentName ?? '—'}</span>
            </div>
            <div>
              <span className="text-slate-500">Role: </span>
              <span className="font-medium text-slate-800">
                {(profile.roles ?? data.roles ?? []).join(', ') || '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Designation: </span>
              <span className="font-medium text-slate-800">{profile.designation ?? '—'}</span>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {isAdmin ? (
          <>
            <StatCard label="Total Assets" value={usage.asset_count ?? 0} tone="brand" />
            <StatCard label="Active Assignments" value={usage.active_assignment_count ?? 0} tone="sky" />
            <StatCard label="Users" value={usage.user_count ?? 0} tone="violet" />
            <StatCard label="Open Maintenance" value={usage.open_maintenance_count ?? 0} tone="amber" />
            <StatCard label="Departments" value={usage.department_count ?? 0} tone="emerald" />
            <StatCard label="Warranty Expiring" value={usage.expiring_warranty_count ?? 0} tone="rose" />
          </>
        ) : (
          <>
            <StatCard label="My Assigned Assets" value={usage.my_active_assignment_count ?? 0} tone="sky" />
            <StatCard label="Unread Notifications" value={usage.unread_notification_count ?? 0} tone="amber" />
            <StatCard
              label="My Open Maintenance"
              value={(data.myMaintenance ?? []).filter((m: any) => m.status !== 'Completed').length}
              tone="rose"
            />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {can('users.read') && (
          <QuickLink
            title="User Management"
            text="Create users, set roles and manage employee profiles."
            buttonLabel="Manage Users"
            onClick={() => navigate('/users')}
          />
        )}
        {can('assets.read') && (
          <QuickLink
            title="Assets"
            text="View the asset register, asset status and assignments."
            buttonLabel="Open Assets"
            onClick={() => navigate('/assets')}
          />
        )}
        {can('assignments.read') && (
          <QuickLink
            title={isAssignmentManager ? 'Asset Assignments' : 'My Assignments'}
            text="See assigned assets, allocation details and return status."
            buttonLabel={isAssignmentManager ? 'Open Assignments' : 'My Assignments'}
            onClick={() => navigate('/assignments')}
          />
        )}
        {can('audit_logs.read') && (
          <QuickLink
            title="Audit Logs"
            text="Review recent activity and system changes."
            buttonLabel="Open Audit Logs"
            onClick={() => navigate('/audit-logs')}
          />
        )}
        {!can('users.read') && can('maintenance.read') && (
          <QuickLink
            title="Maintenance"
            text="View maintenance requests for your assigned assets."
            buttonLabel="Open Maintenance"
            onClick={() => navigate('/maintenance')}
          />
        )}
      </div>

      {isAdmin && (
        <>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="mb-4 text-sm font-semibold text-slate-700">Asset overview by status</h2>
              <div className="space-y-3">
                {(data.assetsByStatus ?? []).length === 0 && (
                  <p className="text-sm text-slate-400">No assets registered yet.</p>
                )}
                {(data.assetsByStatus ?? []).map((row: any) => (
                  <div key={row.status}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="capitalize text-slate-600">{row.status}</span>
                      <span className="font-semibold text-slate-800">{row.count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-brand-500"
                        style={{ width: `${Math.max(4, (Number(row.count) / maxStatus) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <h2 className="mb-4 text-sm font-semibold text-slate-700">Assets by category</h2>
              <div className="space-y-2">
                {(data.assetsByCategory ?? []).length === 0 && (
                  <p className="text-sm text-slate-400">No categorized assets yet.</p>
                )}
                {(data.assetsByCategory ?? []).map((row: any) => (
                  <div
                    key={row.category_name}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"
                  >
                    <span className="text-slate-600">{row.category_name}</span>
                    <span className="font-semibold text-slate-800">{row.count}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card className="mt-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-700">Asset assignment information</h2>
              {can('assignments.read') && (
                <Button size="sm" variant="secondary" onClick={() => navigate('/assignments')}>
                  View all assignments
                </Button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="th">Asset</th>
                    <th className="th">Assigned to</th>
                    <th className="th">Department</th>
                    <th className="th">Allocated</th>
                    <th className="th">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data.recentAssignments ?? []).length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-2 py-6 text-center text-sm text-slate-400">
                        No active asset assignments.
                      </td>
                    </tr>
                  )}
                  {(data.recentAssignments ?? []).map((a: any) => (
                    <tr key={a.id}>
                      <td className="td">
                        <div className="font-medium text-slate-800">{a.asset_name}</div>
                        <div className="font-mono text-xs text-slate-400">{a.asset_code}</div>
                      </td>
                      <td className="td">{a.employee_name ?? '—'}</td>
                      <td className="td">{a.department_name ?? '—'}</td>
                      <td className="td">{formatDate(a.allocation_date)}</td>
                      <td className="td">
                        <Badge value={a.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-700">Recent asset activities</h2>
                {can('audit_logs.read') && (
                  <Button size="sm" variant="secondary" onClick={() => navigate('/audit-logs')}>
                    Open audit logs
                  </Button>
                )}
              </div>
              <div className="space-y-2">
                {(data.recentAudit ?? []).length === 0 && (
                  <p className="text-sm text-slate-400">No activity yet.</p>
                )}
                {(data.recentAudit ?? []).map((a: any) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600"
                  >
                    <span>
                      <span className="font-medium text-slate-800">
                        {a.user_name ?? 'System'}
                      </span>{' '}
                      {a.action} {String(a.module ?? '').replace(/_/g, ' ')}
                    </span>
                    <span className="text-slate-400">{formatDateTime(a.timestamp)}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-700">Open maintenance</h2>
                {can('maintenance.read') && (
                  <Button size="sm" variant="secondary" onClick={() => navigate('/maintenance')}>
                    Open maintenance
                  </Button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="th">Asset</th>
                      <th className="th">Type</th>
                      <th className="th">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data.openMaintenance ?? []).length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-2 py-6 text-center text-sm text-slate-400">
                          No open maintenance requests.
                        </td>
                      </tr>
                    )}
                    {(data.openMaintenance ?? []).map((m: any) => (
                      <tr key={m.id}>
                        <td className="td">
                          <div className="font-medium text-slate-800">{m.asset_name}</div>
                          <div className="font-mono text-xs text-slate-400">{m.asset_code}</div>
                        </td>
                        <td className="td">{m.maintenance_type}</td>
                        <td className="td">
                          <Badge value={m.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      )}

      {!isAdmin && (
        <Card className="mt-6">
          <h2 className="mb-4 text-sm font-semibold text-slate-700">My assets</h2>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="th">Asset ID</th>
                  <th className="th">Asset</th>
                  <th className="th">Category</th>
                  <th className="th">Allocated</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.myAssignments ?? []).length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-2 py-6 text-center text-sm text-slate-400">
                      No assets are assigned to you.
                    </td>
                  </tr>
                )}
                {(data.myAssignments ?? []).map((a: any) => (
                  <tr key={a.id}>
                    <td className="td font-mono text-xs">{a.asset_code}</td>
                    <td className="td font-medium text-slate-800">{a.asset_name}</td>
                    <td className="td">{a.category_name ?? '—'}</td>
                    <td className="td">{formatDate(a.allocation_date)}</td>
                    <td className="td">
                      <Badge value={a.asset_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
