import { AlertCircle, Inbox, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function LoadingState({ label }: { label?: string }) {
  const { t } = useApp();
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-3 p-10 rounded-2xl border border-border bg-card text-muted shadow-[0_1px_3px_rgba(23,32,29,0.05)]"
    >
      <Loader2 className="w-5 h-5 animate-spin text-primary" />
      <span>{label ?? t.loading}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useApp();
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl border border-[#F5C2C2] bg-[#FDECEC] text-[#8F2424]"
    >
      <div className="flex items-center gap-3">
        <AlertCircle className="w-5 h-5 shrink-0" />
        <span>{message ?? t.errorGeneric}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="touch-target px-4 py-2 rounded-[10px] border border-[#8F2424] text-sm font-medium hover:bg-[#8F2424] hover:text-white transition"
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
    <div className="flex flex-col items-center justify-center gap-2 p-10 rounded-2xl border border-border bg-card text-muted text-center shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
      <Inbox className="w-8 h-8 text-accent" />
      <p>{message ?? t.emptyCases}</p>
    </div>
  );
}
