import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  FileCheck,
  HeartHandshake,
  Lock,
  Shield,
  Users,
  Utensils,
} from 'lucide-react';
import { CaseCard } from '../components/CaseCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import type { CaseItem, PublicStats } from '../types';

export function HomePage() {
  const { t } = useApp();
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, c] = await Promise.all([
        apiFetch<PublicStats>('/public/stats'),
        apiFetch<CaseItem[]>('/cases?status=verified'),
      ]);
      setStats(s);
      setCases(c.slice(0, 3));
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  return (
    <div className="space-y-16">
      {/* 2. Hero */}
      <section className="max-w-6xl mx-auto px-4 pt-12 pb-6">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 sm:p-12">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[var(--primary)] mb-4">
            {t.tagline}
          </h1>
          <p className="text-base sm:text-lg text-[var(--muted)] max-w-2xl mb-8 leading-relaxed">
            {t.heroSubtitle}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/apply"
              className="touch-target inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[var(--primary)] text-[#FAF8F3] font-medium hover:bg-[var(--primary-hover)] transition"
            >
              <span>{t.applyForChild}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/cases"
              className="touch-target inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-[var(--primary)] text-[var(--primary)] bg-[var(--bg)] font-medium hover:bg-[var(--surface)] transition"
            >
              <span>{t.supportAChild}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 3. Live counts from the API */}
      <section className="max-w-6xl mx-auto px-4">
        {error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              <p className="text-sm text-[var(--muted)] mb-1">{t.statsVerified}</p>
              <p className="text-3xl font-bold text-[var(--primary)]">
                {stats ? stats.verified_count : '—'}
              </p>
            </div>
            <div className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              <p className="text-sm text-[var(--muted)] mb-1">{t.statsWaiting}</p>
              <p className="text-3xl font-bold text-[var(--primary)]">
                {stats ? stats.waiting_count : '—'}
              </p>
            </div>
            <div className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              <p className="text-sm text-[var(--muted)] mb-1">{t.statsAdmitted}</p>
              <p className="text-3xl font-bold text-[var(--primary)]">
                {stats ? stats.admitted_count : '—'}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* 4. How it works: Apply, Verify, Accept, Admit, Follow */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-4">
        <h2 className="text-2xl font-bold mb-6">{t.howItWorksTitle}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { title: t.step1Title, desc: t.step1Desc },
            { title: t.step2Title, desc: t.step2Desc },
            { title: t.step3Title, desc: t.step3Desc },
            { title: t.step4Title, desc: t.step4Desc },
            { title: t.step5Title, desc: t.step5Desc },
          ].map((step) => (
            <div
              key={step.title}
              className="p-5 rounded-xl border border-[var(--border)] bg-[var(--surface)]"
            >
              <h3 className="font-semibold text-[var(--primary)] mb-2">{step.title}</h3>
              <p className="text-sm text-[var(--muted)] leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Barriers we solve: four cards */}
      <section className="max-w-6xl mx-auto px-4">
        <h2 className="text-2xl font-bold mb-6">{t.barriersTitle}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--bg)]">
            <BookOpen className="w-6 h-6 text-[var(--accent)] mb-3" />
            <h3 className="font-semibold mb-1.5">{t.barrierCard1Title}</h3>
            <p className="text-sm text-[var(--muted)]">{t.barrierCard1Desc}</p>
          </div>
          <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--bg)]">
            <Utensils className="w-6 h-6 text-[var(--accent)] mb-3" />
            <h3 className="font-semibold mb-1.5">{t.barrierCard2Title}</h3>
            <p className="text-sm text-[var(--muted)]">{t.barrierCard2Desc}</p>
          </div>
          <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--bg)]">
            <FileCheck className="w-6 h-6 text-[var(--accent)] mb-3" />
            <h3 className="font-semibold mb-1.5">{t.barrierCard3Title}</h3>
            <p className="text-sm text-[var(--muted)]">{t.barrierCard3Desc}</p>
          </div>
          <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--bg)]">
            <Users className="w-6 h-6 text-[var(--accent)] mb-3" />
            <h3 className="font-semibold mb-1.5">{t.barrierCard4Title}</h3>
            <p className="text-sm text-[var(--muted)]">{t.barrierCard4Desc}</p>
          </div>
        </div>
      </section>

      {/* 6. Cases waiting for support: up to 3 anonymous cards */}
      <section className="max-w-6xl mx-auto px-4">
        <div className="flex items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl font-bold">{t.waitingCasesTitle}</h2>
          <Link
            to="/cases"
            className="text-sm font-medium text-[var(--primary)] underline inline-flex items-center gap-1"
          >
            <span>{t.viewAllCases}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : cases.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {cases.map((item) => (
              <CaseCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </section>

      {/* 7. Privacy and safety promise */}
      <section className="max-w-6xl mx-auto px-4">
        <div className="p-6 sm:p-8 rounded-xl border border-[var(--accent)] bg-[var(--surface)] flex flex-col sm:flex-row items-start gap-4">
          <div className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--border)]">
            <Lock className="w-6 h-6 text-[var(--accent)]" />
          </div>
          <div>
            <h2 className="text-xl font-bold mb-2 flex items-center gap-2">
              <Shield className="w-5 h-5 text-[var(--primary)]" />
              <span>{t.privacyTitle}</span>
            </h2>
            <p className="text-sm sm:text-base text-[var(--muted)] leading-relaxed">
              {t.privacyDesc}
            </p>
            <div className="mt-3 flex items-center gap-2 text-xs text-[var(--muted)]">
              <HeartHandshake className="w-4 h-4 text-[var(--accent)]" />
              <span>Every identity view is logged with viewer, case, and timestamp.</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
