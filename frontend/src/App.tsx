import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import { Alert, Card, Loading } from './components/ui';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import AssetsPage from './pages/AssetsPage';
import AssignmentsPage from './pages/AssignmentsPage';
import MaintenancePage from './pages/MaintenancePage';
import MasterDataPage from './pages/MasterDataPage';
import UsersPage from './pages/UsersPage';
import RolesPage from './pages/RolesPage';
import SubscriptionPage from './pages/SubscriptionPage';
import NotificationsPage from './pages/NotificationsPage';
import AuditLogsPage from './pages/AuditLogsPage';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loading label="Restoring session..." />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function PermissionGate({
  permissions,
  children,
}: {
  permissions: string[];
  children: ReactNode;
}) {
  const { canAny } = useAuth();
  if (!canAny(...permissions)) {
    return (
      <Card>
        <Alert kind="error">
          You do not have permission to open this page. Ask your organization admin for access.
        </Alert>
      </Card>
    );
  }
  return <>{children}</>;
}

function OrganizationAdminGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user?.roles?.includes('Organization Admin')) {
    return (
      <Card>
        <Alert kind="error">
          Only the Organization Admin can open Roles &amp; Permissions. Ask your organization admin for access.
        </Alert>
      </Card>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route
          index
          element={
            <PermissionGate permissions={['dashboard.read']}>
              <DashboardPage />
            </PermissionGate>
          }
        />
        <Route
          path="assets"
          element={
            <PermissionGate permissions={['assets.read']}>
              <AssetsPage />
            </PermissionGate>
          }
        />
        <Route
          path="assignments"
          element={
            <PermissionGate permissions={['assignments.read']}>
              <AssignmentsPage />
            </PermissionGate>
          }
        />
        <Route
          path="maintenance"
          element={
            <PermissionGate permissions={['maintenance.read', 'warranties.read']}>
              <MaintenancePage />
            </PermissionGate>
          }
        />
        <Route
          path="master-data"
          element={
            <PermissionGate permissions={['master_data.read']}>
              <MasterDataPage />
            </PermissionGate>
          }
        />
        <Route
          path="users"
          element={
            <PermissionGate permissions={['users.read']}>
              <UsersPage />
            </PermissionGate>
          }
        />
        <Route
          path="roles"
          element={
            <PermissionGate permissions={['roles.read']}>
              <OrganizationAdminGate>
                <RolesPage />
              </OrganizationAdminGate>
            </PermissionGate>
          }
        />
        <Route
          path="subscription"
          element={
            <PermissionGate permissions={['subscriptions.read']}>
              <SubscriptionPage />
            </PermissionGate>
          }
        />
        <Route
          path="notifications"
          element={
            <PermissionGate permissions={['notifications.read']}>
              <NotificationsPage />
            </PermissionGate>
          }
        />
        <Route
          path="audit-logs"
          element={
            <PermissionGate permissions={['audit_logs.read']}>
              <AuditLogsPage />
            </PermissionGate>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
