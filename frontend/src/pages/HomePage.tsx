import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  FileCheck,
  HeartHandshake,
  Lock,
  Shield,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { ErrorState } from '../components/StateViews';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatNumber } from '../lib/format';
import type { PublicStats, UserRole } from '../types';

export function HomePage() {
  const { t, lang } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 5000);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const loadData = async () => {
    setError(null);
    try {
      const s = await apiFetch<PublicStats>('/public/stats');
      setStats(s);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errorGeneric);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const goProtected = (target: string, allowedRoles?: UserRole[]) => {
    if (!user) {
      navigate('/login', {
        state: { from: target, toast: t.loginRequiredToast },
      });
      return;
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
      showToast(t.wrongRoleToast);
      return;
    }
    navigate(target);
  };

  return (
    <div className="py-10 space-y-20">
      {/* Role / action toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="toast-slide-in fixed top-20 right-4 z-50 max-w-sm p-4 rounded-2xl border border-primary/40 bg-card shadow-xl flex items-start gap-3 text-sm text-text"
        >
          <span className="flex-1 font-medium leading-snug">{toast}</span>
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

      {/* Hero */}
      <section className="rounded-2xl border border-border bg-card p-8 sm:p-14 shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
        <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-text mb-4">
          {t.tagline}
        </h1>
        <p className="text-base sm:text-lg text-muted max-w-2xl mb-8 leading-relaxed">
          {t.heroSubtitle}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => goProtected('/apply', ['family', 'admin'])}
            className="touch-target inline-flex items-center gap-2 px-6 py-3 rounded-[10px] bg-primary text-white font-medium hover:bg-primary-hover transition"
          >
            <span>{t.applyForChild}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          {user?.role !== 'family' && (
            <button
              type="button"
              onClick={() => goProtected('/cases', ['supporter', 'admin'])}
              className="touch-target inline-flex items-center gap-2 px-6 py-3 rounded-[10px] border border-primary text-primary bg-card font-medium hover:bg-soft transition"
            >
              <span>{t.supportAChild}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => goProtected('/report', ['family', 'admin'])}
            className="touch-target inline-flex items-center gap-2 px-6 py-3 rounded-[10px] border border-border text-text bg-card font-medium hover:bg-soft transition"
          >
            <span>{t.navReportChild}</span>
          </button>
        </div>
      </section>

      {/* Live counts */}
      <section>
        {error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {[
              { label: t.statsVerified, value: stats ? formatNumber(stats.verified_count, lang) : '—' },
              { label: t.statsWaiting, value: stats ? formatNumber(stats.waiting_count, lang) : '—' },
              { label: t.statsAdmitted, value: stats ? formatNumber(stats.admitted_count, lang) : '—' },
            ].map((card) => (
              <button
                key={card.label}
                type="button"
                onClick={() => goProtected(user?.role === 'family' ? '/dashboard' : '/cases')}
                className="text-left p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] hover:border-primary/50 hover:shadow-md transition"
              >
                <p className="text-sm text-muted mb-1">{card.label}</p>
                <p className="text-3xl font-bold text-primary">{card.value}</p>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* How it works */}
      <section id="how-it-works">
        <h2 className="text-2xl sm:text-3xl font-bold mb-6">{t.howItWorksTitle}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { title: t.step1Title, desc: t.step1Desc },
            { title: t.step2Title, desc: t.step2Desc },
            { title: t.step3Title, desc: t.step3Desc },
            { title: t.step4Title, desc: t.step4Desc },
            { title: t.step5Title, desc: t.step5Desc },
          ].map((step) => (
            <button
              key={step.title}
              type="button"
              onClick={() => goProtected('/how-it-works')}
              className="text-left p-5 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] hover:border-primary/50 hover:shadow-md transition"
            >
              <h3 className="font-semibold text-primary mb-2">{step.title}</h3>
              <p className="text-sm text-muted leading-relaxed">{step.desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Barriers we solve */}
      <section>
        <h2 className="text-2xl sm:text-3xl font-bold mb-6">{t.barriersTitle}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
            <BookOpen className="w-6 h-6 text-accent mb-3" />
            <h3 className="font-semibold mb-1.5">{t.barrierCard1Title}</h3>
            <p className="text-sm text-muted">{t.barrierCard1Desc}</p>
          </div>
          <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
            <Utensils className="w-6 h-6 text-accent mb-3" />
            <h3 className="font-semibold mb-1.5">{t.barrierCard2Title}</h3>
            <p className="text-sm text-muted">{t.barrierCard2Desc}</p>
          </div>
          <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
            <FileCheck className="w-6 h-6 text-accent mb-3" />
            <h3 className="font-semibold mb-1.5">{t.barrierCard3Title}</h3>
            <p className="text-sm text-muted">{t.barrierCard3Desc}</p>
          </div>
          <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
            <Users className="w-6 h-6 text-accent mb-3" />
            <h3 className="font-semibold mb-1.5">{t.barrierCard4Title}</h3>
            <p className="text-sm text-muted">{t.barrierCard4Desc}</p>
          </div>
        </div>
      </section>

      {/* Privacy and safety promise */}
      <section>
        <div className="p-6 sm:p-8 rounded-2xl border border-border bg-soft flex flex-col sm:flex-row items-start gap-4">
          <div className="p-3 rounded-xl bg-card border border-border">
            <Lock className="w-6 h-6 text-accent" />
          </div>
          <div>
            <h2 className="text-xl font-bold mb-2 flex items-center gap-2 text-primary">
              <Shield className="w-5 h-5 text-accent" />
              <span>{t.privacyTitle}</span>
            </h2>
            <p className="text-sm sm:text-base text-text leading-relaxed">{t.privacyDesc}</p>
            <div className="mt-3 flex items-center gap-2 text-xs text-muted">
              <HeartHandshake className="w-4 h-4 text-accent" />
              <span>Every identity view is logged with viewer, case, and timestamp.</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
