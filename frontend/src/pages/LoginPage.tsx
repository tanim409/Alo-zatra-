import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Lock, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { renderGoogleButton } from '../lib/googleAuth';
import { translateBackendMessage } from '../lib/i18nHelper';
import type { UserRole } from '../types';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string) || '';

export function LoginPage() {
  const { t, lang } = useApp();
  const { login, demoLogin, googleLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const navState = (location.state as { from?: string; toast?: string } | null) ?? null;

  const [toast, setToast] = useState<string | null>(navState?.toast ?? null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (navState?.toast) {
      setToast(navState.toast);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 5000);
    }
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [navState?.toast]);

  const redirectAfterLogin = (role: UserRole) => {
    const from = navState?.from;
    const defaultDest = role === 'admin' ? '/admin' : '/dashboard';
    if (!from) {
      navigate(defaultDest);
      return;
    }
    const allowed =
      (from.startsWith('/apply') && (role === 'family' || role === 'admin')) ||
      (from.startsWith('/report') && (role === 'family' || role === 'admin')) ||
      (from.startsWith('/cases') && (role === 'supporter' || role === 'admin')) ||
      from.startsWith('/how-it-works') ||
      from.startsWith('/dashboard');
    navigate(allowed ? from : defaultDest);
  };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Google Sign-In state
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const [pendingGoogleToken, setPendingGoogleToken] = useState<string | null>(null);
  const [googleStep, setGoogleStep] = useState<'none' | 'needs_role' | 'needs_password'>('none');
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [googleRole, setGoogleRole] = useState<'family' | 'supporter'>('family');
  const [googleLinkPassword, setGoogleLinkPassword] = useState('');
  const [googleInfo, setGoogleInfo] = useState<string | null>(null);

  const handleGoogleCredential = async (credential: string) => {
    setError(null);
    setGoogleInfo(null);
    setSubmitting(true);
    try {
      const res = await googleLogin({ id_token: credential });
      if (res.status === 'authenticated' && res.user) {
        redirectAfterLogin(res.user.role);
      } else if (res.status === 'needs_role') {
        setPendingGoogleToken(credential);
        setGoogleEmail(res.email || null);
        setGoogleInfo(res.message_bn || null);
        setGoogleStep('needs_role');
      } else if (res.status === 'needs_password') {
        setPendingGoogleToken(credential);
        setGoogleEmail(res.email || null);
        setGoogleInfo(res.message_bn || null);
        setGoogleStep('needs_password');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'গুগল দিয়ে লগইন করা যায়নি। আবার চেষ্টা করুন।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !googleBtnRef.current) return;
    return renderGoogleButton(
      googleBtnRef.current,
      GOOGLE_CLIENT_ID,
      (cred) => void handleGoogleCredential(cred),
      { width: 320, text: 'continue_with' }
    );
  }, []);

  const handleCompleteGoogleRole = async () => {
    if (!pendingGoogleToken) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await googleLogin({ id_token: pendingGoogleToken, role: googleRole });
      if (res.status === 'authenticated' && res.user) {
        redirectAfterLogin(res.user.role);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'গুগল নিবন্ধন ব্যর্থ হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteGoogleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingGoogleToken) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await googleLogin({
        id_token: pendingGoogleToken,
        password: googleLinkPassword,
      });
      if (res.status === 'authenticated' && res.user) {
        redirectAfterLogin(res.user.role);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'পাসওয়ার্ড ভুল হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const loggedIn = await login(email, password);
      redirectAfterLogin(loggedIn.role);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ইমেইল অথবা পাসওয়ার্ড ভুল হয়েছে।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async (role: UserRole) => {
    setError(null);
    setSubmitting(true);
    try {
      const loggedIn = await demoLogin(role);
      redirectAfterLogin(loggedIn.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ডেমো লগইন ব্যর্থ হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="py-12">
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="toast-slide-in fixed top-20 right-4 z-50 max-w-sm p-4 rounded-2xl border border-primary/40 bg-card shadow-xl flex items-start gap-3 text-sm text-text"
        >
          <span className="flex-1 font-medium leading-snug">{translateBackendMessage(toast, lang)}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="text-muted hover:text-text shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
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
                    ? 'অ্যাডমিন প্রতিটি শিশুর আবেদন যাচাই করেন।'
                    : 'Admins review every child application before listing.'}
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
                    : 'Monthly attendance and food/item support are tracked with early 75% alerts.'}
                </p>
              </div>
            </li>
          </ul>
        </section>

        {/* Right column: Login form, Google Sign-In, and demo buttons */}
        <section className="space-y-6">
          <div className="p-6 sm:p-8 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
            <h2 className="text-2xl font-bold mb-1">{t.navLogin}</h2>
            <p className="text-sm text-muted mb-6">
              {lang === 'bn'
                ? 'ইমেইল বা গুগল অ্যাকাউন্ট দিয়ে প্রবেশ করুন।'
                : 'Sign in with your account or use a one-click synthetic demo role below.'}
            </p>

            {error && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-xl border border-[#F5C2C2] bg-[#FDECEC] text-[#8F2424] text-sm"
              >
                {translateBackendMessage(error, lang)}
              </div>
            )}

            {googleStep === 'needs_role' && (
              <div className="mb-4 p-4 rounded-xl border border-primary/30 bg-soft space-y-3">
                <p className="text-xs text-text font-medium">
                  {googleInfo || 'আপনার ভূমিকা বেছে নিন:'} ({googleEmail})
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setGoogleRole('family')}
                    className={`touch-target px-3 py-2 rounded-[10px] border text-xs font-semibold ${
                      googleRole === 'family'
                        ? 'bg-primary text-white border-primary'
                        : 'bg-card border-border text-text'
                    }`}
                  >
                    {lang === 'bn' ? 'শিক্ষার্থী / পরিবার' : 'Student / Family'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGoogleRole('supporter')}
                    className={`touch-target px-3 py-2 rounded-[10px] border text-xs font-semibold ${
                      googleRole === 'supporter'
                        ? 'bg-primary text-white border-primary'
                        : 'bg-card border-border text-text'
                    }`}
                  >
                    {lang === 'bn' ? 'সহায়তাকারী' : 'Supporter'}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCompleteGoogleRole()}
                  className="touch-target w-full px-4 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-60"
                >
                  {lang === 'bn' ? 'গুগল দিয়ে অ্যাকাউন্ট তৈরি করুন' : 'Continue with Google'}
                </button>
              </div>
            )}

            {googleStep === 'needs_password' && (
              <form
                onSubmit={handleCompleteGoogleLink}
                className="mb-4 p-4 rounded-xl border border-primary/30 bg-soft space-y-3"
              >
                <p className="text-xs text-text font-medium">
                  {googleInfo} ({googleEmail})
                </p>
                <input
                  type="password"
                  required
                  placeholder={lang === 'bn' ? 'আপনার বর্তমান পাসওয়ার্ড' : 'Your existing password'}
                  value={googleLinkPassword}
                  onChange={(e) => setGoogleLinkPassword(e.target.value)}
                  className="touch-target w-full px-3 py-2 rounded-[10px] border border-border bg-card text-sm"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="touch-target w-full px-4 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-60"
                >
                  {lang === 'bn' ? 'পাসওয়ার্ড যাচাই ও লিংক করুন' : 'Verify & Link Google'}
                </button>
              </form>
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

            {GOOGLE_CLIENT_ID && (
              <div className="mt-4 pt-4 border-t border-border flex flex-col items-center gap-2">
                <p className="text-xs text-muted">
                  {lang === 'bn' ? 'অথবা গুগল দিয়ে প্রবেশ করুন' : 'Or continue with Google'}
                </p>
                <div ref={googleBtnRef} />
              </div>
            )}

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
            <div className="grid grid-cols-3 gap-2.5">
              {(['family', 'supporter', 'admin'] as UserRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDemo(role)}
                  className="touch-target px-3 py-2.5 rounded-[10px] border border-primary/40 bg-card text-primary text-sm font-medium capitalize hover:bg-soft transition"
                >
                  Demo: {role === 'family' ? 'student' : role}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
