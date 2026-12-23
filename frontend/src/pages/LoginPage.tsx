import { useState } from 'react';
import type { FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Alert, Button } from '../components/ui';

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [tenantCode, setTenantCode] = useState('ASTRIX');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(tenantCode, email, password);
      navigate('/');
    } catch (err: any) {
      setError(err?.message ?? 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const fill = (mail: string, pass: string) => {
    setEmail(mail);
    setPassword(pass);
    setTenantCode('ASTRIX');
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-brand-900 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500 text-2xl font-bold text-white shadow-lg">
            A
          </div>
          <h1 className="text-2xl font-bold tracking-wide text-white">ASTRIX</h1>
          <p className="mt-1 text-sm text-slate-300">Asset Management System</p>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
          <h2 className="text-lg font-semibold text-slate-800">Sign in</h2>
          <p className="mb-5 mt-1 text-sm text-slate-500">
            Use your organization code, email and password.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <Alert kind="error">{error}</Alert>}
            <label className="block">
              <span className="label">Organization code</span>
              <input
                className="input"
                value={tenantCode}
                onChange={(e) => setTenantCode(e.target.value)}
                placeholder="ASTRIX"
                required
              />
            </label>
            <label className="block">
              <span className="label">Email</span>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@organization.com"
                required
              />
            </label>
            <label className="block">
              <span className="label">Password</span>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
              />
            </label>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>

          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <div className="mb-2 font-semibold text-slate-700">Demo accounts (click to fill)</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded border border-slate-300 bg-white px-2 py-1 hover:bg-slate-100"
                onClick={() => fill('admin@astrix.local', 'Admin@123')}
              >
                Admin
              </button>
              <button
                type="button"
                className="rounded border border-slate-300 bg-white px-2 py-1 hover:bg-slate-100"
                onClick={() => fill('priya.manager@astrix.local', 'User@123')}
              >
                Asset Manager
              </button>
              <button
                type="button"
                className="rounded border border-slate-300 bg-white px-2 py-1 hover:bg-slate-100"
                onClick={() => fill('arjun.tech@astrix.local', 'User@123')}
              >
                Technician
              </button>
              <button
                type="button"
                className="rounded border border-slate-300 bg-white px-2 py-1 hover:bg-slate-100"
                onClick={() => fill('neha.employee@astrix.local', 'User@123')}
              >
                Employee
              </button>
              <button
                type="button"
                className="rounded border border-slate-300 bg-white px-2 py-1 hover:bg-slate-100"
                onClick={() => fill('vikram.auditor@astrix.local', 'User@123')}
              >
                Auditor
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
