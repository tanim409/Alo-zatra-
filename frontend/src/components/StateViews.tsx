import { AlertCircle, Inbox, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function LoadingState({ label }: { label?: string }) {
  const { t } = useApp();
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-3 p-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]"
    >
      <Loader2 className="w-5 h-5 animate-spin text-[var(--primary)]" />
      <span>{label ?? t.loading}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useApp();
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl border border-[#D7A69F] bg-[#F7ECEA] text-[#7D2E25]"
    >
      <div className="flex items-center gap-3">
        <AlertCircle className="w-5 h-5 shrink-0" />
        <span>{message ?? t.errorGeneric}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="touch-target px-4 py-2 rounded-xl border border-[#7D2E25] text-sm font-medium hover:bg-[#7D2E25] hover:text-white transition"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ message }: { message?: string }) {
  const { t } = useApp();
  return (
    <div className="flex flex-col items-center justify-center gap-2 p-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] text-center">
      <Inbox className="w-8 h-8 text-[var(--accent)]" />
      <p>{message ?? t.emptyCases}</p>
    </div>
  );
}
