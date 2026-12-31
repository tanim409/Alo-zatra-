import { useApp } from '../context/AppContext';
import type { CaseStatus } from '../types';

export function StatusBadge({ status }: { status: CaseStatus }) {
  const { t } = useApp();

  const labelMap: Record<CaseStatus, string> = {
    submitted: t.statusSubmitted,
    verified: t.statusVerified,
    accepted: t.statusAccepted,
    admitted: t.statusAdmitted,
    fees_paid: t.statusFeesPaid,
    completed: t.statusCompleted,
    rejected: t.statusRejected,
    withdrawn: t.statusWithdrawn,
  };

  const styleMap: Record<CaseStatus, string> = {
    submitted: 'bg-[#F2EDE2] text-[#5F5B50] border-[#D7CEBC]',
    verified: 'bg-[#FAF3DF] text-[#7A5E1B] border-[#B8943F]',
    accepted: 'bg-[#EEF1E4] text-[#4A5328] border-[#8D9963]',
    admitted: 'bg-[#4A5328] text-[#FAF8F3] border-[#4A5328]',
    fees_paid: 'bg-[#4A5328] text-[#FAF8F3] border-[#4A5328]',
    completed: 'bg-[#2D3512] text-[#FAF8F3] border-[#2D3512]',
    rejected: 'bg-[#F7ECEA] text-[#7D2E25] border-[#D7A69F]',
    withdrawn: 'bg-[#EFECE6] text-[#5F5B50] border-[#D4CFC4]',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${styleMap[status]}`}
    >
      {labelMap[status] ?? status}
    </span>
  );
}
