import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types';

export function LoginPage() {
  const { t } = useApp();
  const { login, demoLogin } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const loggedIn = await login(email, password);
      navigate(loggedIn.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async (role: UserRole) => {
    setError(null);
    setSubmitting(true);
    try {
      const loggedIn = await demoLogin(role);
      navigate(loggedIn.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 space-y-6">
      <div className="p-6 sm:p-8 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <h1 className="text-2xl font-bold mb-2">{t.navLogin}</h1>
        <p className="text-sm text-[var(--muted)] mb-6">
          Sign in with your account or use a one-click synthetic demo role below.
        </p>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl border border-[#D7A69F] bg-[#F7ECEA] text-[#7D2E25] text-sm"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium mb-1">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-medium mb-1">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="touch-target w-full px-4 py-3 rounded-xl bg-[var(--primary)] text-[#FAF8F3] font-medium hover:bg-[var(--primary-hover)] disabled:opacity-60 transition"
          >
            {submitting ? 'Signing in...' : t.navLogin}
          </button>
        </form>

        <p className="mt-4 text-sm text-[var(--muted)]">
          New here?{' '}
          <Link to="/register" className="text-[var(--primary)] underline font-medium">
            {t.navRegister}
          </Link>
        </p>
      </div>

      {/* One-click Demo Logins */}
      <div className="p-6 rounded-xl border border-[var(--accent)] bg-[var(--bg)]">
        <h2 className="text-base font-bold mb-1">One-Click Demo Login (Synthetic)</h2>
        <p className="text-xs text-[var(--muted)] mb-4">
          Verification in demo accounts is simulated and labelled.
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          {(['family', 'supporter', 'school', 'admin'] as UserRole[]).map((role) => (
            <button
              key={role}
              type="button"
              disabled={submitting}
              onClick={() => void handleDemo(role)}
              className="touch-target px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-medium capitalize hover:border-[var(--primary)] transition"
            >
              Demo: {role}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
