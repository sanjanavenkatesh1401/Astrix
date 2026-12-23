import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

interface NavItem {
  to: string;
  label: string;
  icon: string;
  permissions: string[];
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: '▦', permissions: ['dashboard.read'], end: true },
  { to: '/assets', label: 'Assets', icon: '▣', permissions: ['assets.read'] },
  { to: '/assignments', label: 'Assignments', icon: '⇄', permissions: ['assignments.read'] },
  { to: '/maintenance', label: 'Maintenance', icon: '⚙', permissions: ['maintenance.read', 'warranties.read'] },
  { to: '/master-data', label: 'Master Data', icon: '▤', permissions: ['master_data.read'] },
  { to: '/users', label: 'Users', icon: '◉', permissions: ['users.read'] },
  { to: '/roles', label: 'Roles', icon: '◆', permissions: ['roles.read'] },
  { to: '/subscription', label: 'Subscription', icon: '▬', permissions: ['subscriptions.read'] },
  { to: '/notifications', label: 'Notifications', icon: '◈', permissions: ['notifications.read'] },
  { to: '/audit-logs', label: 'Audit Logs', icon: '≣', permissions: ['audit_logs.read'] },
];

export default function Layout() {
  const { user, logout, canAny } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  const isAssignmentManager = canAny(
    'assignments.create',
    'assignments.transfer',
    'assignments.return',
  );
  const visibleItems = NAV_ITEMS.filter((item) => canAny(...item.permissions)).map((item) => ({
    ...item,
    label:
      item.to === '/assignments' && !isAssignmentManager ? 'My Assignments' : item.label,
  }));

  useEffect(() => {
    let active = true;
    async function loadUnread() {
      if (!user?.permissions?.includes('notifications.read')) return;
      try {
        const data = await api('/notifications');
        if (active) setUnread(Number(data.unread ?? 0));
      } catch {
        // ignore badge errors
      }
    }
    void loadUnread();
    const timer = window.setInterval(loadUnread, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user, location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-slate-100">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-slate-900 text-slate-300 transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-500 text-base font-bold text-white">
            A
          </div>
          <div>
            <div className="text-base font-bold tracking-wide text-white">ASTRIX</div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              Asset Management
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-brand-600 text-white shadow'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <span className="w-4 text-center text-base leading-none">{item.icon}</span>
              <span className="flex-1">{item.label}</span>
              {item.to === '/notifications' && unread > 0 && (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-800 px-4 py-4">
          <div className="truncate text-sm font-medium text-white">{user?.name}</div>
          <div className="truncate text-xs text-slate-400">{user?.roles?.join(', ')}</div>
          {user?.designation && (
            <div className="truncate text-xs text-slate-500">{user.designation}</div>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-600 lg:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              ☰
            </button>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-800">
                {user?.organizationName}
              </div>
              <div className="text-xs text-slate-400">
                Organization code: <span className="font-mono">{user?.tenantCode}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-sm font-medium text-slate-700">{user?.email}</div>
              <div className="text-xs text-slate-400">Signed in</div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Logout
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
