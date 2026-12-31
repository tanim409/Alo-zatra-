import { useEffect, useState } from 'react';
import { CaseCard } from '../components/CaseCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import type { CaseItem } from '../types';

export function CasesPage() {
  const { t, lang, lookups } = useApp();
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [district, setDistrict] = useState('');
  const [barrier, setBarrier] = useState('');
  const [status, setStatus] = useState('');

  const loadCases = async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (district) params.set('district', district);
    if (barrier) params.set('barrier', barrier);
    if (status) params.set('status', status);
    const query = params.toString() ? `?${params.toString()}` : '';
    try {
      const data = await apiFetch<CaseItem[]>(`/cases${query}`);
      setCases(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCases();
  }, [district, barrier, status]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold mb-2">{t.navCases}</h1>
        <p className="text-sm text-[var(--muted)]">
          Verified cases only. Child identity is protected until responsibility is approved.
        </p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <div>
          <label htmlFor="filter-district" className="block text-xs font-medium mb-1">
            {t.districtLabel}
          </label>
          <select
            id="filter-district"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="touch-target w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          >
            <option value="">All</option>
            {lookups?.districts.map((d) => (
              <option key={d.code} value={d.code}>
                {lang === 'bn' ? d.name_bn : d.name_en}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-barrier" className="block text-xs font-medium mb-1">
            {t.barrierLabel}
          </label>
          <select
            id="filter-barrier"
            value={barrier}
            onChange={(e) => setBarrier(e.target.value)}
            className="touch-target w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          >
            <option value="">All</option>
            {lookups?.barriers.map((b) => (
              <option key={b.code} value={b.code}>
                {lang === 'bn' ? b.label_bn : b.label_en}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-status" className="block text-xs font-medium mb-1">
            Status
          </label>
          <select
            id="filter-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="touch-target w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          >
            <option value="">All</option>
            <option value="verified">{t.statusVerified}</option>
            <option value="accepted">{t.statusAccepted}</option>
            <option value="admitted">{t.statusAdmitted}</option>
            <option value="fees_paid">{t.statusFeesPaid}</option>
            <option value="completed">{t.statusCompleted}</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={loadCases} />
      ) : cases.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {cases.map((item) => (
            <CaseCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
