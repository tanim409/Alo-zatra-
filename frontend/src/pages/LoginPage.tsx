import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types';

export function LoginPage() {
  const { t, lang } = useApp();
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
      navigate(loggedIn.role === 'admin' ? '/dashboard?tab=admin' : '/dashboard');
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
      navigate(loggedIn.role === 'admin' ? '/dashboard?tab=admin' : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="py-12">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
        {/* Left column: What ShikkhaSetu does in 3 short points */}
        <section className="p-8 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-6">
          <div>
            <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-soft text-primary mb-3">
              SDG 10 • Target 10.2
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold mb-2">{t.brand}</h1>
            <p className="text-sm text-muted leading-relaxed">{t.heroSubtitle}</p>
          </div>

          <ul className="space-y-4 text-sm">
            <li className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {lang === 'bn' ? '১. যাচাইকৃত আবেদন' : '1. Verified applications'}
                </p>
                <p className="text-muted">
                  {lang === 'bn'
                    ? 'স্কুল ও অনুমোদিত সংস্থা প্রতিটি শিশুর আবেদন যাচাই করে।'
                    : 'Schools and verified organisations review every child application before listing.'}
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {lang === 'bn' ? '২. কঠোর পরিচয় সুরক্ষা' : '2. Strict identity protection'}
                </p>
                <p className="text-muted">
                  {lang === 'bn'
                    ? 'অনুমোদন ছাড়া কোনো শিশুর নাম, ঠিকানা বা ফোন নম্বর প্রকাশ করা হয় না।'
                    : 'Child name, address, and guardian phone stay hidden until responsibility is approved.'}
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {lang === 'bn' ? '৩. ভর্তি ও উপস্থিতি অনুসরণ' : '3. Admission & attendance'}
                </p>
                <p className="text-muted">
                  {lang === 'bn'
                    ? 'ভর্তির পর প্রতি মাসে উপস্থিতি ও খাদ্য/উপকরণ সহায়তা ট্র্যাক করা হয়।'
                    : 'Schools confirm admission and track monthly attendance with early 75% alerts.'}
                </p>
              </div>
            </li>
          </ul>
        </section>

        {/* Right column: Login form and demo buttons */}
        <section className="space-y-6">
          <div className="p-6 sm:p-8 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
            <h2 className="text-2xl font-bold mb-1">{t.navLogin}</h2>
            <p className="text-sm text-muted mb-6">
              Sign in with your account or use a one-click synthetic demo role below.
            </p>

            {error && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-xl border border-[#F5C2C2] bg-[#FDECEC] text-[#8F2424] text-sm"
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
                  className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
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
                  className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="touch-target w-full px-4 py-3 rounded-[10px] bg-primary text-white font-medium hover:bg-primary-hover disabled:opacity-60 transition"
              >
                {submitting ? 'Signing in...' : t.navLogin}
              </button>
            </form>

            <p className="mt-4 text-sm text-muted">
              New here?{' '}
              <Link to="/register" className="text-primary underline font-medium">
                {t.navRegister}
              </Link>
            </p>
          </div>

          <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
            <h3 className="text-base font-bold mb-1">One-Click Demo Login (Synthetic)</h3>
            <p className="text-xs text-muted mb-4">
              Verification in demo accounts is simulated and labelled.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {(['family', 'supporter', 'school', 'admin'] as UserRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDemo(role)}
                  className="touch-target px-3 py-2.5 rounded-[10px] border border-primary/40 bg-card text-primary text-sm font-medium capitalize hover:bg-soft transition"
                >
                  Demo: {role}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
