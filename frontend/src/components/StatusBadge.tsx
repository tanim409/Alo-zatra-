import {
  Award,
  CheckCircle2,
  Clock,
  GraduationCap,
  HeartHandshake,
  Receipt,
  XCircle,
} from 'lucide-react';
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

  const iconMap: Record<CaseStatus, React.ReactNode> = {
    submitted: <Clock className="w-3.5 h-3.5 shrink-0" />,
    verified: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
    accepted: <HeartHandshake className="w-3.5 h-3.5 shrink-0" />,
    admitted: <GraduationCap className="w-3.5 h-3.5 shrink-0" />,
    fees_paid: <Receipt className="w-3.5 h-3.5 shrink-0" />,
    completed: <Award className="w-3.5 h-3.5 shrink-0" />,
    rejected: <XCircle className="w-3.5 h-3.5 shrink-0" />,
    withdrawn: <XCircle className="w-3.5 h-3.5 shrink-0" />,
  };

  const styleMap: Record<CaseStatus, string> = {
    submitted: 'bg-[#F1F3F2] text-muted border-border',
    verified: 'bg-[#FFF3EC] text-[#9A4212] border-[#F6D3BE]',
    accepted: 'bg-soft text-primary border-[#C4E1D7]',
    admitted: 'bg-soft text-primary border-[#A5D3C4]',
    fees_paid: 'bg-soft text-primary border-[#A5D3C4]',
    completed: 'bg-[#DCF2EA] text-[#0B4A3C] border-[#9AD1BE]',
    rejected: 'bg-[#FDECEC] text-[#8F2424] border-[#F5C2C2]',
    withdrawn: 'bg-[#F1F3F2] text-muted border-border',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${styleMap[status]}`}
    >
      {iconMap[status]}
      <span>{labelMap[status] ?? status}</span>
    </span>
  );
}
