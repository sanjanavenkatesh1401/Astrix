import { useCallback, useEffect, useState } from 'react';
import { api, formatDateTime } from '../lib/api';
import * as T from '../lib/types';
import { Alert, Badge, Button, Card, EmptyState, Loading, PageHeader } from '../components/ui';

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<T.NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api<{ notifications: T.NotificationItem[]; unread: number }>(
        '/notifications',
      );
      setNotifications(res.notifications);
      setUnread(res.unread);
      setError('');
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load notifications');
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

  const markRead = async (id: string) => {
    try {
      await api(`/notifications/${id}/read`, { method: 'PATCH' });
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Action failed');
    }
  };

  const markAll = async () => {
    try {
      await api('/notifications/read-all', { method: 'POST' });
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Action failed');
    }
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle={`${unread} unread notification${unread === 1 ? '' : 's'}.`}
        actions={
          unread > 0 && (
            <Button variant="secondary" onClick={markAll}>
              Mark all as read
            </Button>
          )
        }
      />

      {error && (
        <div className="mb-4">
          <Alert kind="error">{error}</Alert>
        </div>
      )}

      {loading ? (
        <Loading />
      ) : (
        <Card className="!p-0">
          {notifications.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">No notifications.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className={`flex flex-wrap items-start justify-between gap-3 px-5 py-4 ${
                    n.status === 'read' ? '' : 'bg-brand-50/40'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="mb-1 flex items-center gap-2">
                      <Badge value={n.status} />
                      <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                        {n.notification_type.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700">{n.message}</p>
                    <p className="mt-1 text-xs text-slate-400">{formatDateTime(n.created_at)}</p>
                  </div>
                  {n.status !== 'read' && (
                    <Button size="sm" variant="secondary" onClick={() => markRead(n.id)}>
                      Mark read
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
