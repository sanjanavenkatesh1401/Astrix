import { useCallback, useEffect, useState } from 'react';
import { api, formatDate } from '../lib/api';
import * as T from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { Alert, Badge, Button, Card, Loading, PageHeader } from '../components/ui';

export default function SubscriptionPage() {
  const { can } = useAuth();
  const [plans, setPlans] = useState<T.Plan[]>([]);
  const [subscriptions, setSubscriptions] = useState<T.TenantSubscription[]>([]);
  const [usage, setUsage] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, s, d] = await Promise.all([
        api<T.Plan[]>('/subscription-plans'),
        api<T.TenantSubscription[]>('/tenant-subscriptions'),
        api('/dashboard').catch(() => null),
      ]);
      setPlans(p);
      setSubscriptions(s);
      setUsage(d?.usage ?? null);
      setError('');
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load subscription');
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

  const current = subscriptions.find((s) => s.status === 'active') ?? subscriptions[0] ?? null;

  const switchPlan = async (plan: T.Plan) => {
    if (current?.plan_id === plan.id && current.status === 'active') return;
    if (!window.confirm(`Change the organization plan to ${plan.plan_name}?`)) return;
    setSaving(true);
    setNotice('');
    setError('');
    try {
      if (current) {
        await api(`/tenant-subscriptions/${current.id}`, {
          method: 'PUT',
          body: { planId: plan.id, status: 'active' },
        });
      } else {
        await api('/tenant-subscriptions', { method: 'POST', body: { planId: plan.id } });
      }
      setNotice(`Subscription changed to ${plan.plan_name}.`);
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Failed to change plan');
    } finally {
      setSaving(false);
    }
  };

  const featureList = (features?: Record<string, any>) => {
    if (!features) return [];
    const entries: string[] = [];
    for (const [key, value] of Object.entries(features)) {
      const label = key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
      if (typeof value === 'boolean') entries.push(`${label}: ${value ? 'Included' : 'Not included'}`);
      else entries.push(`${label}: ${String(value)}`);
    }
    return entries;
  };

  if (loading) return <Loading />;

  return (
    <div>
      <PageHeader
        title="Subscription"
        subtitle="Manage the organization subscription plan and limits."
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

      {current && (
        <Card className="mb-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Current plan
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{current.plan_name}</div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                <Badge value={current.status} />
                <span>
                  {formatDate(current.start_date)} → {formatDate(current.end_date)}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="rounded-lg bg-slate-50 px-4 py-3">
                <div className="text-xs text-slate-400">Assets</div>
                <div className="font-semibold text-slate-800">
                  {usage?.asset_count ?? 0} / {current.asset_limit ?? '∞'}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 px-4 py-3">
                <div className="text-xs text-slate-400">Users</div>
                <div className="font-semibold text-slate-800">
                  {usage?.user_count ?? 0} / {current.user_limit ?? '∞'}
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map((plan) => {
          const isCurrent = current?.plan_id === plan.id && current?.status === 'active';
          return (
            <div
              key={plan.id}
              className={`card flex flex-col p-5 ${
                isCurrent ? 'ring-2 ring-brand-500' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900">{plan.plan_name}</h3>
                {isCurrent && (
                  <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700">
                    Current
                  </span>
                )}
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Asset limit</dt>
                  <dd className="font-semibold text-slate-800">{plan.asset_limit ?? 'Unlimited'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">User limit</dt>
                  <dd className="font-semibold text-slate-800">{plan.user_limit ?? 'Unlimited'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Storage</dt>
                  <dd className="font-semibold text-slate-800">
                    {plan.storage_limit ? `${Math.round(Number(plan.storage_limit) / 1073741824)} GB` : 'Custom'}
                  </dd>
                </div>
              </dl>
              <ul className="mt-4 flex-1 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
                {featureList(plan.features).map((f) => (
                  <li key={f}>• {f}</li>
                ))}
              </ul>
              {can('subscriptions.update') && (
                <Button
                  className="mt-5 w-full"
                  variant={isCurrent ? 'secondary' : 'primary'}
                  disabled={isCurrent || saving}
                  onClick={() => switchPlan(plan)}
                >
                  {isCurrent ? 'Current plan' : saving ? 'Updating...' : `Switch to ${plan.plan_name}`}
                </Button>
              )}
            </div>
          );
        })}
        {plans.length === 0 && (
          <p className="text-sm text-slate-400">No subscription plans found.</p>
        )}
      </div>

      {subscriptions.length > 0 && (
        <Card className="mt-6">
          <h2 className="mb-4 text-sm font-semibold text-slate-700">Subscription history</h2>
          <div className="table-wrap !shadow-none">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Plan</th>
                  <th className="th">Start</th>
                  <th className="th">End</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subscriptions.map((s) => (
                  <tr key={s.id}>
                    <td className="td font-medium text-slate-800">{s.plan_name}</td>
                    <td className="td">{formatDate(s.start_date)}</td>
                    <td className="td">{formatDate(s.end_date)}</td>
                    <td className="td">
                      <Badge value={s.status} />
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
