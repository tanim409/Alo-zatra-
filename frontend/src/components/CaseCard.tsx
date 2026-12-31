import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { CaseItem } from '../types';
import { StatusBadge } from './StatusBadge';

export function CaseCard({ item }: { item: CaseItem }) {
  const { t, districtLabel, barrierLabel, needLabel } = useApp();

  return (
    <article className="flex flex-col justify-between p-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xs hover:border-[var(--accent)] transition">
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="font-mono text-sm font-semibold text-[var(--primary)]">
            {item.case_code}
          </span>
          <StatusBadge status={item.status} />
        </div>

        <div className="space-y-1.5 text-sm text-[var(--text)] mb-4">
          <p className="font-medium">
            {t.ageLabel}: {item.age} {t.years} • {item.target_class}
          </p>
          <p className="flex items-center gap-1.5 text-[var(--muted)]">
            <MapPin className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>{districtLabel(item.district)}</span>
          </p>
          <p className="flex items-center gap-1.5 text-[var(--muted)]">
            <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>{barrierLabel(item.primary_barrier)}</span>
          </p>
        </div>

        {item.needs.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {item.needs.slice(0, 3).map((n) => (
              <span
                key={n.id}
                className="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]"
              >
                {needLabel(n.need_type)} (৳{Number(n.amount_required).toLocaleString()})
              </span>
            ))}
          </div>
        )}
      </div>

      <Link
        to={`/cases/${item.case_code}`}
        className="touch-target inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl border border-[var(--primary)] text-[var(--primary)] font-medium text-sm hover:bg-[var(--primary)] hover:text-[#FAF8F3] transition"
      >
        <span>{t.viewDetails}</span>
        <ArrowRight className="w-4 h-4" />
      </Link>
    </article>
  );
}
