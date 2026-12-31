import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { formatRefCode, getCaseDisplayLabel } from '../lib/caseLabel';
import type { CaseItem } from '../types';
import { StatusBadge } from './StatusBadge';

export function CaseCard({ item }: { item: CaseItem }) {
  const { t, lang, districtLabel, barrierLabel, needLabel } = useApp();
  const { user } = useAuth();
  const titleLabel = getCaseDisplayLabel(item, user?.role, lang, districtLabel);

  return (
    <article className="flex flex-col justify-between p-5 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] hover:border-primary/40 transition">
      <div>
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h3 className="text-base font-bold text-primary leading-snug">{titleLabel}</h3>
            <p className="font-mono text-[11px] text-muted mt-0.5">
              {formatRefCode(item.case_code, lang)}
            </p>
          </div>
          <StatusBadge status={item.status} />
        </div>

        <div className="space-y-1.5 text-sm text-text mb-4">
          <p className="font-medium">
            {t.ageLabel}: {item.age} {t.years} • {item.target_class}
          </p>
          <p className="flex items-center gap-1.5 text-muted">
            <MapPin className="w-4 h-4 text-accent shrink-0" />
            <span>{districtLabel(item.district)}</span>
          </p>
          <p className="flex items-center gap-1.5 text-muted">
            <BookOpen className="w-4 h-4 text-accent shrink-0" />
            <span>{barrierLabel(item.primary_barrier)}</span>
          </p>
        </div>

        {item.needs.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-5">
            {item.needs.slice(0, 3).map((n) => (
              <span
                key={n.id}
                className="text-xs px-2.5 py-1 rounded-lg border border-border bg-soft text-primary font-medium"
              >
                {needLabel(n.need_type)} (৳{Number(n.amount_required).toLocaleString()})
              </span>
            ))}
          </div>
        )}
      </div>

      <Link
        to={`/cases/${item.case_code}`}
        className="touch-target inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-[10px] bg-primary text-white font-medium text-sm hover:bg-primary-hover transition"
      >
        <span>{t.viewDetails}</span>
        <ArrowRight className="w-4 h-4" />
      </Link>
    </article>
  );
}
