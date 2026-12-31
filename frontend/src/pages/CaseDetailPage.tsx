import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Lock,
  Package,
  Receipt,
  ShieldCheck,
  Shirt,
  Utensils,
} from 'lucide-react';
import { ErrorState, LoadingState } from '../components/StateViews';
import { StatusBadge } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatRefCode, getCaseDisplayLabel } from '../lib/caseLabel';
import type {
  AttendanceRecord,
  CaseConfirmation,
  CaseItem,
  CaseQuestion,
  CaseTransfer,
  FoodPledge,
  ResponsibilityRequest,
} from '../types';

export function CaseDetailPage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { t, lang, lookups, districtLabel, barrierLabel, needLabel } = useApp();
  const { user } = useAuth();

  const fromAdmin = searchParams.get('from') === 'admin' || user?.role === 'admin';
  const adminReturnTab = searchParams.get('tab') || 'verification';

  const [item, setItem] = useState<CaseItem | null>(null);
  const [foodPledges, setFoodPledges] = useState<FoodPledge[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [transfers, setTransfers] = useState<CaseTransfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Forms state
  const [pledgeAmounts, setPledgeAmounts] = useState<Record<string, string>>({});
  const [pledgeMonths, setPledgeMonths] = useState<Record<string, string>>({});
  const [pledgeErrors, setPledgeErrors] = useState<Record<string, string>>({});
  const [confirmPledge, setConfirmPledge] = useState<{
    needId: string;
    label: string;
    amount: number;
    months?: number;
    frequency: string;
  } | null>(null);
  const [myRespReq, setMyRespReq] = useState<ResponsibilityRequest | null>(null);
  const [questions, setQuestions] = useState<CaseQuestion[]>([]);
  const [showAskModal, setShowAskModal] = useState(false);
  const [askMessage, setAskMessage] = useState('');
  const [showRespModal, setShowRespModal] = useState(false);
  const [respFullName, setRespFullName] = useState(user?.full_name ?? '');
  const [respPhone, setRespPhone] = useState(user?.phone ?? '');
  const [respOrg, setRespOrg] = useState(user?.organization_name ?? '');
  const [respSupportType, setRespSupportType] = useState<'full' | 'selected_needs'>('full');
  const [respSelectedNeeds, setRespSelectedNeeds] = useState<string[]>([]);
  const [respDuration, setRespDuration] = useState('12');
  const [respNote, setRespNote] = useState('');
  const [respConsent, setRespConsent] = useState(false);
  const [foodItems, setFoodItems] = useState('20kg rice, 3kg lentils, 2L oil');
  const [foodMonths, setFoodMonths] = useState('3');
  const [showFoodModal, setShowFoodModal] = useState(false);
  const [confirmDelivery, setConfirmDelivery] = useState<{ id: string; label: string } | null>(null);
  const [attMonth, setAttMonth] = useState('2026-04');
  const [attOpen, setAttOpen] = useState('22');
  const [attPresent, setAttPresent] = useState('20');
  const [attProofFile, setAttProofFile] = useState<File | null>(null);
  const [confirmations, setConfirmations] = useState<CaseConfirmation[]>([]);
  const [confSchoolName, setConfSchoolName] = useState('');
  const [confNote, setConfNote] = useState('');
  const [confFile, setConfFile] = useState<File | null>(null);
  const [transferDistrict, setTransferDistrict] = useState('chattogram');
  const [transferReason, setTransferReason] = useState('');
  const [transferExpectedDate, setTransferExpectedDate] = useState('');
  const [showTransferModal, setShowTransferModal] = useState(false);

  const loadAll = async () => {
    if (!code) return;
    setLoading(true);
    setError(null);
    try {
      const c = await apiFetch<CaseItem>(`/cases/${code}`);
      setItem(c);
      const [fp, att] = await Promise.all([
        apiFetch<FoodPledge[]>(`/cases/${code}/food-pledges`).catch(() => []),
        apiFetch<AttendanceRecord[]>(`/cases/${code}/attendance`).catch(() => []),
      ]);
      setFoodPledges(fp);
      setAttendance(att);
      if (user) {
        const [tr, mineResp, qs, confs] = await Promise.all([
          apiFetch<CaseTransfer[]>(`/cases/${code}/transfers`).catch(() => []),
          apiFetch<ResponsibilityRequest | null>(`/cases/${code}/responsibility/mine`).catch(() => null),
          apiFetch<CaseQuestion[]>(`/cases/${code}/questions`).catch(() => []),
          apiFetch<CaseConfirmation[]>(`/cases/${code}/confirmations`).catch(() => []),
        ]);
        setTransfers(tr);
        setMyRespReq(mineResp);
        setQuestions(qs);
        setConfirmations(confs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [code, user?.id]);

  const runAction = async (key: string, fn: () => Promise<void>, successText: string) => {
    setActionErr(null);
    setActionMsg(null);
    setBusyKey(key);
    try {
      await fn();
      setActionMsg(successText);
      await loadAll();
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyKey(null);
    }
  };

  if (loading) {
    return (
      <div className="py-10">
        <LoadingState />
      </div>
    );
  }
  if (error || !item) {
    return (
      <div className="py-10">
        <ErrorState message={error ?? 'Case not found'} onRetry={loadAll} />
      </div>
    );
  }

  const isChildWorking =
    item.primary_barrier === 'child_working' || item.barriers.includes('child_working');

  const monthlyTotal = item.needs
    .filter((n) => n.frequency === 'monthly')
    .reduce((acc, n) => acc + Number(n.amount_required), 0);
  const oneTimeTotal = item.needs
    .filter((n) => n.frequency !== 'monthly')
    .reduce((acc, n) => acc + Number(n.amount_required), 0);
  const displayMonthlyCost =
    monthlyTotal > 0 ? monthlyTotal : Number(item.estimated_monthly_cost || 0);

  const crumbRoot = fromAdmin
    ? { label: lang === 'bn' ? 'অ্যাডমিন' : 'Admin', to: `/admin?tab=${adminReturnTab}` }
    : user
    ? { label: lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard', to: '/dashboard' }
    : { label: lang === 'bn' ? 'সকল কেস' : 'Cases', to: '/cases' };

  const crumbSection = fromAdmin
    ? {
        label:
          adminReturnTab === 'verification'
            ? lang === 'bn'
              ? 'যাচাই'
              : 'Verification'
            : lang === 'bn'
            ? 'সকল কেস'
            : 'All cases',
        to: `/admin?tab=${adminReturnTab}`,
      }
    : user?.role === 'supporter'
    ? item.responsible_supporter_id === user.id
      ? { label: lang === 'bn' ? 'খোঁজখবর' : 'Track', to: '/dashboard?tab=track' }
      : { label: lang === 'bn' ? 'যাচাইকৃত' : 'Verified', to: '/dashboard?tab=verified' }
    : user?.role === 'family'
    ? { label: lang === 'bn' ? 'আমার আবেদন' : 'My application', to: '/dashboard?tab=work' }
    : null;

  const displayLabel = getCaseDisplayLabel(item, user?.role, lang, districtLabel);

  const fallbackBackTo = crumbSection?.to || crumbRoot.to;

  return (
    <div className="py-8 space-y-8">
      {/* Stack-based Back button under navbar */}
      <div>
        <button
          type="button"
          onClick={() => {
            if (window.history.length > 1) {
              navigate(-1);
            } else {
              navigate(fallbackBackTo);
            }
          }}
          className="touch-target inline-flex items-center gap-2 px-4 py-2 rounded-[10px] border border-border bg-card text-sm font-medium text-text hover:bg-soft hover:text-primary transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{lang === 'bn' ? 'পেছনে যান' : 'Back'}</span>
        </button>
      </div>

      {/* Header */}
      <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3 mb-1">
            <h1 className="text-2xl font-bold text-primary">
              {displayLabel}
            </h1>
            <StatusBadge status={item.status} />
          </div>
          <p className="font-mono text-xs text-muted mb-2">
            {formatRefCode(item.case_code, lang)}
          </p>
          <p className="text-sm text-muted">
            {t.ageLabel}: {item.age} {t.years} • {item.target_class} •{' '}
            {districtLabel(item.district)}
            {item.upazila ? ` (${item.upazila})` : ''} • {barrierLabel(item.primary_barrier)}
          </p>
        </div>
      </div>

      {/* Status Stepper (Read-only progress indicator) */}
      <section
        aria-label="Case progress"
        className="p-5 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] overflow-x-auto space-y-2"
      >
        <ol className="flex items-center justify-between gap-2 min-w-[520px] text-xs font-medium">
          {(
            [
              { key: 'submitted', label: t.statusSubmitted },
              { key: 'verified', label: t.statusVerified },
              { key: 'accepted', label: t.statusAccepted },
              { key: 'admitted', label: t.statusAdmitted },
              { key: 'fees_paid', label: t.statusFeesPaid },
              { key: 'completed', label: t.statusCompleted },
            ] as const
          ).map((st, idx, arr) => {
            const order = arr.map((x) => x.key);
            const currentIdx = order.indexOf(item.status as (typeof order)[number]);
            const isDone = currentIdx >= idx;
            const isCurrent = item.status === st.key;
            return (
              <li key={st.key} className="flex-1 flex flex-col items-center gap-1.5 text-center">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border ${
                    isCurrent
                      ? 'bg-primary text-white border-primary'
                      : isDone
                      ? 'bg-soft text-primary border-primary/40'
                      : 'bg-bg text-muted border-border'
                  }`}
                >
                  {idx + 1}
                </div>
                <span className={isCurrent ? 'text-primary font-semibold' : isDone ? 'text-text' : 'text-muted'}>
                  {st.label}
                </span>
              </li>
            );
          })}
        </ol>
        {user?.role !== 'admin' &&
          ['accepted', 'admitted', 'fees_paid'].includes(item.status) && (
            <p className="text-xs text-muted text-center pt-1">
              {lang === 'bn'
                ? 'এই ধাপগুলো দায়িত্বপ্রাপ্ত সহায়তাকারীর প্রমাণের পর অ্যাডমিন অনুমোদন করেন।'
                : 'Only admin-approved admission and fee proofs advance these steps.'}
            </p>
          )}
      </section>

      {actionMsg && (
        <div className="p-4 rounded-2xl border border-primary bg-soft text-primary text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}
      {actionErr && <ErrorState message={actionErr} />}

      {item.status_note && (item.status === 'rejected' || item.status === 'verified') && (
        <div
          className={`p-4 rounded-2xl border text-sm ${
            item.status === 'rejected'
              ? 'border-[#F5C2C2] bg-[#FDECEC] text-[#8F2424]'
              : 'border-border bg-soft text-primary'
          }`}
        >
          <strong>{item.status === 'rejected' ? 'Rejection reason:' : 'Verification note:'}</strong>{' '}
          {item.status_note}
        </div>
      )}

      {user?.role === 'family' && item.responsibility_status === 'requested' && (
        <div className="p-4 rounded-2xl border border-primary/30 bg-soft text-primary text-sm font-medium">
          A supporter has applied to take responsibility for {item.case_code}. Waiting for admin review.
        </div>
      )}

      {/* Private details (hidden until admin approves, or linked school) */}
      {item.visibility_level === 'approved_identity' ||
      item.visibility_level === 'linked_school' ? (
        <section className="p-6 rounded-2xl border border-primary/40 bg-bg space-y-3">
          <div className="flex items-center gap-2 text-primary font-bold">
            <ShieldCheck className="w-5 h-5 text-accent" />
            <span>
              {lang === 'bn' ? 'গোপন তথ্য (অনুমোদিত)' : 'Private details'}{' '}
              <span className="text-xs font-normal text-muted">
                ({item.visibility_level === 'linked_school' ? 'Linked School View' : 'Approved View — Audit Logged'})
              </span>
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <p>
              <strong>Child Name:</strong> {item.child_name}
            </p>
            <p>
              <strong>Target Class:</strong> {item.target_class}
            </p>
            {item.school_name && (
              <p>
                <strong>School Name:</strong> {item.school_name}
              </p>
            )}
            {item.workplace_name && (
              <p>
                <strong>Workplace Name:</strong> {item.workplace_name}
              </p>
            )}
            <p>
              <strong>Birth Reg Check:</strong>{' '}
              {item.has_birth_certificate
                ? `Verified (ends with ${item.birth_reg_last4 ?? '****'})`
                : `No certificate (Temp ID: ${item.temp_id ?? 'N/A'})`}
            </p>
            {item.guardian_phone && (
              <p>
                <strong>Guardian Contact:</strong> {item.guardian_phone}
              </p>
            )}
            {item.address && (
              <p>
                <strong>Full Address:</strong> {item.address}
              </p>
            )}
          </div>
          {item.photo_url && (
            <img
              src={item.photo_url}
              alt="Child case photo"
              className="w-32 h-32 object-cover rounded-2xl border border-border"
            />
          )}
        </section>
      ) : (
        <section className="p-4 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] flex items-center gap-3 text-sm text-muted">
          <Lock className="w-5 h-5 text-accent shrink-0" />
          <span>
            Private details (child name, photo, full address, guardian contact, school and workplace names) are hidden until an admin approves responsibility.
          </span>
        </section>
      )}

      {/* About this child card (before responsibility form) */}
      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
        <h2 className="text-lg font-bold">
          {lang === 'bn' ? 'এই শিশু সম্পর্কে' : 'About this child'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-xs text-muted">{t.ageLabel} &amp; Gender</p>
            <p className="font-medium">
              {item.age} {t.years} • {item.gender}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">{t.classLabel}</p>
            <p className="font-medium">{item.target_class}</p>
          </div>
          <div>
            <p className="text-xs text-muted">{t.districtLabel} &amp; Upazila</p>
            <p className="font-medium">
              {districtLabel(item.district)}
              {item.upazila ? ` — ${item.upazila}` : ''}
            </p>
          </div>
          {item.current_situation && (
            <div className="sm:col-span-2 lg:col-span-3">
              <p className="text-xs text-muted">Current situation</p>
              <p className="font-medium">{item.current_situation}</p>
            </div>
          )}
          {(item.daily_work_type || item.daily_work_hours !== undefined) && (
            <div>
              <p className="text-xs text-muted">Daily work type &amp; hours</p>
              <p className="font-medium">
                {item.daily_work_type || 'None'}
                {item.daily_work_hours !== null && item.daily_work_hours !== undefined
                  ? ` (${item.daily_work_hours} hrs/day)`
                  : ''}
              </p>
            </div>
          )}
          {item.family_situation && (
            <div>
              <p className="text-xs text-muted">Family situation</p>
              <p className="font-medium">{item.family_situation}</p>
            </div>
          )}
          {item.reason_not_attending && (
            <div>
              <p className="text-xs text-muted">Reason for not attending</p>
              <p className="font-medium">{item.reason_not_attending}</p>
            </div>
          )}
          <div>
            <p className="text-xs text-muted">Estimated monthly cost</p>
            <p className="font-medium text-primary">
              {`৳${displayMonthlyCost.toLocaleString()} / month`}
            </p>
          </div>
          {(item.verified_by_label || item.verified_at) && (
            <div>
              <p className="text-xs text-muted">Verified by &amp; when</p>
              <p className="font-medium">
                {item.verified_by_label || 'Verified reviewer'}
                {item.verified_at ? ` • ${new Date(item.verified_at).toLocaleDateString()}` : ''}
              </p>
            </div>
          )}
        </div>
        {item.story && (
          <div className="pt-3 border-t border-border">
            <p className="text-xs text-muted mb-1">Background story (verified non-identifying)</p>
            <p className="text-sm text-text leading-relaxed">{item.story}</p>
          </div>
        )}
      </section>

      {/* What this child needs (full-width card, single source of truth for needs & pledges) */}
      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
        <h2 className="text-lg font-bold">
          {lang === 'bn' ? 'এই শিশুর যা প্রয়োজন' : 'What this child needs'}
        </h2>
        {item.needs.length === 0 ? (
          <p className="text-sm text-muted">No needs listed for this case.</p>
        ) : (
          <>
            <div className="divide-y divide-border">
              {item.needs.map((n) => {
                const reqAmt = Number(n.amount_required);
                const pledgedAmt = Number(n.amount_pledged);
                const remaining = Math.max(0, reqAmt - pledgedAmt);
                const isMonthly = n.frequency === 'monthly' || n.need_type === 'food_support';
                const statusLabel =
                  remaining === 0 ? 'Fulfilled' : pledgedAmt > 0 ? 'Partial' : 'Needed';
                const statusCls =
                  remaining === 0
                    ? 'bg-soft text-primary border-[#A5D3C4]'
                    : pledgedAmt > 0
                    ? 'bg-[#FFF3EC] text-[#9A4212] border-[#F6D3BE]'
                    : 'bg-[#F1F3F2] text-muted border-border';

                const iconMap: Record<string, React.ReactNode> = {
                  books: <BookOpen className="w-5 h-5 text-accent shrink-0" />,
                  uniform: <Shirt className="w-5 h-5 text-accent shrink-0" />,
                  exam_fee: <Receipt className="w-5 h-5 text-accent shrink-0" />,
                  tuition: <GraduationCap className="w-5 h-5 text-accent shrink-0" />,
                  food_support: <Utensils className="w-5 h-5 text-accent shrink-0" />,
                };
                const needIcon = iconMap[n.need_type] ?? (
                  <Package className="w-5 h-5 text-accent shrink-0" />
                );

                return (
                  <div
                    key={n.id}
                    className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="p-2.5 rounded-xl bg-bg border border-border">
                        {needIcon}
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm">{needLabel(n.need_type)}</span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full border border-border bg-bg text-muted">
                            {isMonthly ? 'Monthly' : 'One-time'}
                          </span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${statusCls}`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        {n.description && (
                          <p className="text-xs text-muted">{n.description}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
                      <div>
                        <p className="text-[11px] text-muted">Amount</p>
                        <p className="font-semibold">৳{reqAmt.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted">Pledged</p>
                        <p className="font-semibold text-primary">৳{pledgedAmt.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted">Remaining</p>
                        <p className="font-semibold">৳{remaining.toLocaleString()}</p>
                      </div>

                      {user && (user.role === 'supporter' || user.role === 'admin') && remaining > 0 && item.status !== 'submitted' && (
                        <div className="space-y-1.5">
                          <label
                            htmlFor={`pledge-amt-${n.id}`}
                            className="block text-xs font-semibold text-text"
                          >
                            আপনি কত টাকা দিতে চান?
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              id={`pledge-amt-${n.id}`}
                              type="number"
                              min={1}
                              max={remaining}
                              step={1}
                              value={pledgeAmounts[n.id] ?? ''}
                              onChange={(e) => {
                                setPledgeAmounts((prev) => ({ ...prev, [n.id]: e.target.value }));
                                setPledgeErrors((prev) => {
                                  const next = { ...prev };
                                  delete next[n.id];
                                  return next;
                                });
                              }}
                              className="touch-target w-28 px-2.5 py-1.5 rounded-[10px] border border-border bg-bg text-xs"
                            />
                            {n.frequency === 'monthly' && (
                              <input
                                type="number"
                                min={1}
                                max={24}
                                step={1}
                                placeholder={lang === 'bn' ? 'মাস' : 'Months'}
                                aria-label={lang === 'bn' ? 'কত মাস' : 'Number of months'}
                                value={pledgeMonths[n.id] ?? ''}
                                onChange={(e) =>
                                  setPledgeMonths((prev) => ({ ...prev, [n.id]: e.target.value }))
                                }
                                className="touch-target w-20 px-2.5 py-1.5 rounded-[10px] border border-border bg-bg text-xs"
                              />
                            )}
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() => {
                                const raw = (pledgeAmounts[n.id] ?? '').trim();
                                const amt = Number(raw);
                                if (!raw || !Number.isInteger(amt) || amt < 1) {
                                  setPledgeErrors((prev) => ({
                                    ...prev,
                                    [n.id]: `১ থেকে ৳${remaining.toLocaleString()} এর মধ্যে পূর্ণ সংখ্যা লিখুন।`,
                                  }));
                                  return;
                                }
                                if (amt > remaining) {
                                  setPledgeErrors((prev) => ({
                                    ...prev,
                                    [n.id]: `সর্বোচ্চ বাকি পরিমাণ ৳${remaining.toLocaleString()} টাকার বেশি দেওয়া যাবে না।`,
                                  }));
                                  return;
                                }
                                let monthsNum: number | undefined;
                                if (n.frequency === 'monthly') {
                                  const rawMo = (pledgeMonths[n.id] ?? '').trim();
                                  monthsNum = Number(rawMo || '1');
                                  if (!Number.isInteger(monthsNum) || monthsNum < 1 || monthsNum > 24) {
                                    setPledgeErrors((prev) => ({
                                      ...prev,
                                      [n.id]: 'মাসের সংখ্যা ১ থেকে ২৪ এর মধ্যে পূর্ণ সংখ্যা দিন।',
                                    }));
                                    return;
                                  }
                                }
                                setConfirmPledge({
                                  needId: n.id,
                                  label: needLabel(n.need_type),
                                  amount: amt,
                                  months: monthsNum,
                                  frequency: n.frequency ?? 'one_time',
                                });
                              }}
                              className="touch-target inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover disabled:opacity-60 transition"
                            >
                              {busyKey === `pledge-${n.id}` && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              <span>
                                {busyKey === `pledge-${n.id}`
                                  ? lang === 'bn'
                                    ? 'সংরক্ষণ হচ্ছে...'
                                    : 'Saving...'
                                  : lang === 'bn'
                                  ? 'সহায়তা করুন'
                                  : 'Support this'}
                              </span>
                            </button>
                          </div>
                          <p className="text-[11px] text-muted">
                            প্রতিশ্রুতি (ডেমো, টাকা লেনদেন হয় না)
                          </p>
                          {pledgeErrors[n.id] && (
                            <p role="alert" className="text-xs text-[#8F2424] font-medium">
                              {pledgeErrors[n.id]}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Totals row */}
            {(() => {
              const oneTimeTotal = item.needs
                .filter((n) => n.frequency !== 'monthly' && n.need_type !== 'food_support')
                .reduce((acc, n) => acc + Number(n.amount_required), 0);
              const monthlyTotal = item.needs
                .filter((n) => n.frequency === 'monthly' || n.need_type === 'food_support')
                .reduce((acc, n) => acc + Number(n.amount_required), 0);
              const totalRemaining = item.needs.reduce(
                (acc, n) => acc + Math.max(0, Number(n.amount_required) - Number(n.amount_pledged)),
                0
              );
              return (
                <div className="pt-4 border-t border-border grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                  <div className="p-3 rounded-xl bg-bg border border-border">
                    <p className="text-xs text-muted">One-time total</p>
                    <p className="font-bold">৳{oneTimeTotal.toLocaleString()}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-bg border border-border">
                    <p className="text-xs text-muted">Monthly total</p>
                    <p className="font-bold text-primary">৳{monthlyTotal.toLocaleString()} / mo</p>
                  </div>
                  <div className="p-3 rounded-xl bg-bg border border-border">
                    <p className="text-xs text-muted">Remaining</p>
                    <p className="font-bold">৳{totalRemaining.toLocaleString()}</p>
                  </div>
                </div>
              );
            })()}
          </>
        )}
      </section>

      {/* What responsibility means card */}
      <section className="p-6 rounded-2xl border border-border bg-soft space-y-3">
        <h2 className="text-lg font-bold text-primary">
          {lang === 'bn' ? 'দায়িত্ব গ্রহণের অর্থ কী' : 'What responsibility means'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="p-3.5 rounded-xl bg-card border border-border">
            <p className="text-xs text-muted">Monthly cost</p>
            <p className="font-bold text-primary mt-0.5">
              {`৳${displayMonthlyCost.toLocaleString()} / month`}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-card border border-border">
            <p className="text-xs text-muted">Duration</p>
            <p className="font-bold text-text mt-0.5">1 academic year (12 months)</p>
          </div>
          <div className="p-3.5 rounded-xl bg-card border border-border">
            <p className="text-xs text-muted">Key duties</p>
            <p className="text-xs text-text mt-0.5">
              Cover school &amp; food pledges, coordinate admission with the school, and follow up if attendance drops below 75%.
            </p>
          </div>
        </div>
      </section>

      {/* F5: Take Responsibility & School Confirmation */}
      {user?.role === 'supporter' &&
        user.status !== 'verified' &&
        item.status === 'verified' && (
          <p className="p-4 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] flex items-center gap-2 text-sm text-muted">
            <Lock className="w-4 h-4 text-accent shrink-0" />
            <span>
              {lang === 'bn'
                ? 'লক করা: দায়িত্ব গ্রহণ করতে আপনার অ্যাকাউন্টটি অ্যাডমিন দ্বারা যাচাইকৃত হতে হবে।'
                : 'Locked: Admin verification of your supporter account is required before requesting responsibility.'}
            </span>
          </p>
        )}

      {user?.role === 'supporter' &&
        user.status === 'verified' &&
        item.status === 'verified' && (
          <section className="p-6 rounded-2xl border border-primary/30 bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold">Support &amp; Responsibility</h2>
                <p className="text-sm text-muted">
                  Ask a question to the team or apply to take full responsibility for {item.case_code}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAskModal(true)}
                  className="touch-target px-4 py-2.5 rounded-[10px] border border-primary text-primary text-sm font-medium hover:bg-soft transition"
                >
                  Ask a question
                </button>

                {!myRespReq ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRespFullName(user.full_name || '');
                      setRespPhone(user.phone || '');
                      setRespOrg(user.organization_name || '');
                      setShowRespModal(true);
                    }}
                    className="touch-target px-5 py-2.5 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover transition"
                  >
                    Take responsibility
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border capitalize ${
                        myRespReq.status === 'approved'
                          ? 'bg-soft text-primary border-primary/40'
                          : myRespReq.status === 'rejected'
                          ? 'bg-[#FDECEC] text-[#8F2424] border-[#F5C2C2]'
                          : 'bg-[#FFF3EC] text-[#9A4212] border-[#F6D3BE]'
                      }`}
                    >
                      Request: {myRespReq.status}
                    </span>
                    {myRespReq.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() =>
                          void runAction(
                            'cancel-resp',
                            async () => {
                              await apiFetch(`/cases/${item.case_code}/responsibility/cancel`, {
                                method: 'POST',
                              });
                            },
                            'Responsibility request cancelled.'
                          )
                        }
                        className="touch-target px-3.5 py-2 rounded-[10px] border border-[#F5C2C2] text-[#8F2424] text-xs font-medium hover:bg-[#FDECEC] disabled:opacity-60 transition"
                      >
                        {busyKey === 'cancel-resp' ? 'Cancelling...' : 'Cancel request'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {myRespReq?.status === 'rejected' && myRespReq.decision_reason && (
              <p className="text-xs text-[#8F2424] bg-[#FDECEC] border border-[#F5C2C2] rounded-xl p-3">
                <strong>Rejection reason:</strong> {myRespReq.decision_reason}
              </p>
            )}

            {questions.length > 0 && (
              <div className="pt-3 border-t border-border space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-muted">
                  Your Questions
                </h3>
                {questions.map((q) => (
                  <div key={q.id} className="p-3 rounded-xl border border-border bg-bg text-xs space-y-1">
                    <p className="font-medium text-text">Q: {q.message}</p>
                    {q.admin_reply ? (
                      <p className="text-primary font-medium">Admin reply: {q.admin_reply}</p>
                    ) : (
                      <p className="text-muted">Waiting for admin reply...</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

      {/* Ask a Question Modal */}
      {showAskModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ask a question"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(
                'ask-q',
                async () => {
                  await apiFetch(`/cases/${item.case_code}/questions`, {
                    method: 'POST',
                    body: JSON.stringify({ message: askMessage }),
                  });
                  setAskMessage('');
                  setShowAskModal(false);
                },
                'Question sent to admin.'
              );
            }}
            className="w-full max-w-md p-6 rounded-2xl border border-border bg-card shadow-xl space-y-4"
          >
            <h3 className="text-lg font-bold">Ask a question about {item.case_code}</h3>
            <textarea
              rows={4}
              required
              minLength={3}
              placeholder="Write your question for the admin team..."
              value={askMessage}
              onChange={(e) => setAskMessage(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAskModal(false)}
                className="touch-target px-4 py-2 rounded-[10px] border border-border text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  busyKey !== null ||
                  (respSupportType === 'selected_needs' && respSelectedNeeds.length === 0)
                }
                className="touch-target inline-flex items-center gap-1.5 px-5 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-60 transition"
              >
                {busyKey === 'ask-q' && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{busyKey === 'ask-q' ? 'Sending...' : 'Send Question'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Take Responsibility Modal */}
      {showRespModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Take responsibility"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 overflow-y-auto"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(
                'resp-req',
                async () => {
                  await apiFetch(`/cases/${item.case_code}/responsibility`, {
                    method: 'POST',
                    body: JSON.stringify({
                      full_name: respFullName,
                      phone: respPhone,
                      occupation_or_org: respOrg,
                      support_type: respSupportType,
                      selected_need_ids: respSupportType === 'selected_needs' ? respSelectedNeeds : [],
                      duration_months: Number(respDuration),
                      note: respNote || null,
                      privacy_consent: respConsent,
                    }),
                  });
                  setShowRespModal(false);
                },
                'Responsibility request submitted for admin approval.'
              );
            }}
            className="w-full max-w-lg p-6 rounded-2xl border border-border bg-card shadow-xl space-y-4 my-8"
          >
            <h3 className="text-lg font-bold">Take Responsibility — {item.case_code}</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Full name *</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={respFullName}
                  onChange={(e) => setRespFullName(e.target.value)}
                  className="touch-target w-full px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Phone *</label>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={respPhone}
                  onChange={(e) => setRespPhone(e.target.value)}
                  className="touch-target w-full px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Occupation / Organisation *</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={respOrg}
                  onChange={(e) => setRespOrg(e.target.value)}
                  className="touch-target w-full px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Duration (months) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={36}
                  value={respDuration}
                  onChange={(e) => setRespDuration(e.target.value)}
                  className="touch-target w-full px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Support type *</label>
              <select
                value={respSupportType}
                onChange={(e) => setRespSupportType(e.target.value as 'full' | 'selected_needs')}
                className="touch-target w-full px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
              >
                <option value="full">Full support (all needs)</option>
                <option value="selected_needs">Selected needs only</option>
              </select>
            </div>

            {respSupportType === 'selected_needs' && (
              <div className="p-3 rounded-xl border border-border bg-bg space-y-2">
                <p className="text-xs font-medium">Select needs to cover:</p>
                {item.needs.map((n) => (
                  <label key={n.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={respSelectedNeeds.includes(n.id)}
                      onChange={() =>
                        setRespSelectedNeeds((prev) =>
                          prev.includes(n.id) ? prev.filter((x) => x !== n.id) : [...prev, n.id]
                        )
                      }
                      className="w-4 h-4 accent-primary"
                    />
                    <span>
                      {needLabel(n.need_type)} — ৳{Number(n.amount_required).toLocaleString()} (
                      {n.frequency === 'monthly' || n.need_type === 'food_support' ? 'Monthly' : 'One-time'})
                    </span>
                  </label>
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Optional note</label>
              <textarea
                rows={2}
                value={respNote}
                onChange={(e) => setRespNote(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
              />
            </div>

            {/* Monthly and total cost preview */}
            {(() => {
              const months = Math.max(1, Number(respDuration) || 1);
              const relevant = item.needs.filter(
                (n) => respSupportType === 'full' || respSelectedNeeds.includes(n.id)
              );
              const monthly = relevant
                .filter((n) => n.frequency === 'monthly' || n.need_type === 'food_support')
                .reduce((acc, n) => acc + Number(n.amount_required), 0);
              const oneTime = relevant
                .filter((n) => n.frequency !== 'monthly' && n.need_type !== 'food_support')
                .reduce((acc, n) => acc + Number(n.amount_required), 0);
              const baseMonthly =
                respSupportType === 'full' && monthly === 0 && item.estimated_monthly_cost
                  ? Number(item.estimated_monthly_cost)
                  : monthly;
              const total = oneTime + baseMonthly * months;
              const displayMonthly = baseMonthly > 0 ? baseMonthly : Math.round(total / months);
              return (
                <div className="p-3.5 rounded-xl border border-border bg-soft grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-muted">Estimated monthly cost</p>
                    <p className="font-bold text-primary">৳{displayMonthly.toLocaleString()} / mo</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted">Estimated total ({months} mo)</p>
                    <p className="font-bold text-text">৳{total.toLocaleString()}</p>
                  </div>
                </div>
              );
            })()}

            <label className="flex items-start gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                required
                checked={respConsent}
                onChange={(e) => setRespConsent(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-primary"
              />
              <span>
                I agree to protect the child&apos;s identity, never share private details publicly, and follow ShikkhaSetu&apos;s child safeguarding policy. *
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRespModal(false)}
                className="touch-target px-4 py-2 rounded-[10px] border border-border text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  busyKey !== null ||
                  (respSupportType === 'selected_needs' && respSelectedNeeds.length === 0)
                }
                className="touch-target inline-flex items-center gap-1.5 px-5 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-60 transition"
              >
                {busyKey === 'resp-req' && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{busyKey === 'resp-req' ? 'Submitting...' : 'Submit Request'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Approved Responsible Supporter: School Admission & Fee Proof Submissions */}
      {(user?.id === item.responsible_supporter_id || user?.role === 'admin') &&
        ['accepted', 'admitted', 'fees_paid'].includes(item.status) && (
          <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
            <h2 className="text-lg font-bold">School Admission &amp; Fee Proofs</h2>
            <p className="text-xs text-muted">
              Approved responsible supporter submits school name, admission proof, and fee receipt. Admin approves before status changes.
            </p>

            {confirmations.length > 0 && (
              <ul className="space-y-2 text-xs">
                {confirmations.map((cf) => (
                  <li
                    key={cf.id}
                    className="p-3 rounded-xl border border-border bg-bg flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold capitalize">
                        {cf.confirmation_type.replace('_', ' ')}
                      </span>
                      {cf.school_name ? ` • ${cf.school_name}` : ''}
                      {cf.note ? ` • ${cf.note}` : ''}
                      {cf.decision_note ? ` • Admin: ${cf.decision_note}` : ''}
                    </div>
                    <div className="flex items-center gap-2">
                      {cf.proof_url && (
                        <a
                          href={cf.proof_url}
                          target="_blank"
                          rel="noreferrer"
                          className="underline text-primary"
                        >
                          View proof
                        </a>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full border capitalize font-medium ${
                          cf.status === 'approved'
                            ? 'bg-soft text-primary border-[#A5D3C4]'
                            : cf.status === 'rejected'
                            ? 'bg-[#FDECEC] text-[#8F2424] border-[#F5C2C2]'
                            : 'bg-[#FFF3EC] text-[#9A4212] border-[#F6D3BE]'
                        }`}
                      >
                        {cf.status}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {(item.status === 'accepted' || item.status === 'admitted') && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cType = item.status === 'accepted' ? 'admission' : 'fee_receipt';
                  void runAction(
                    'submit-conf',
                    async () => {
                      const fd = new FormData();
                      fd.append('confirmation_type', cType);
                      if (confSchoolName) fd.append('school_name', confSchoolName);
                      if (confNote) fd.append('note', confNote);
                      if (confFile) fd.append('file', confFile);
                      await apiFetch(`/cases/${item.case_code}/confirmations`, {
                        method: 'POST',
                        body: fd,
                      });
                      setConfSchoolName('');
                      setConfNote('');
                      setConfFile(null);
                    },
                    `${cType === 'admission' ? 'Admission' : 'Fee receipt'} proof submitted for admin review.`
                  );
                }}
                className="p-4 rounded-xl border border-border bg-bg space-y-3"
              >
                <h3 className="text-sm font-bold">
                  {item.status === 'accepted'
                    ? 'Submit School Name & Admission Proof'
                    : 'Submit Fee Receipt Proof'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {item.status === 'accepted' && (
                    <input
                      type="text"
                      required
                      placeholder="School name *"
                      value={confSchoolName}
                      onChange={(e) => setConfSchoolName(e.target.value)}
                      className="touch-target px-3 py-2 rounded-[10px] border border-border bg-card text-sm"
                    />
                  )}
                  <input
                    type="text"
                    placeholder="Note (optional)"
                    value={confNote}
                    onChange={(e) => setConfNote(e.target.value)}
                    className="touch-target px-3 py-2 rounded-[10px] border border-border bg-card text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Proof file (stored in private bucket) *
                  </label>
                  <input
                    type="file"
                    required
                    onChange={(e) => setConfFile(e.target.files?.[0] ?? null)}
                    className="text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyKey !== null}
                  className="touch-target inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover disabled:opacity-60 transition"
                >
                  {busyKey === 'submit-conf' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {item.status === 'accepted' ? 'Submit Admission Proof' : 'Submit Fee Receipt'}
                  </span>
                </button>
              </form>
            )}

            {user?.role === 'admin' && (item.status === 'admitted' || item.status === 'fees_paid') && (
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void runAction(
                    'confirm-complete',
                    async () => {
                      await apiFetch(`/cases/${item.case_code}/school-confirm`, {
                        method: 'POST',
                        body: JSON.stringify({ action: 'complete' }),
                      });
                    },
                    'Case marked completed.'
                  )
                }
                className="touch-target inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] border border-primary text-primary text-xs font-medium hover:bg-soft disabled:opacity-60 transition"
              >
                {busyKey === 'confirm-complete' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Mark Completed</span>
              </button>
            )}
          </section>
        )}

      {/* F9: Food Support for child_working */}
      {isChildWorking && (() => {
        const activePledge = foodPledges.find((fp) => fp.status === 'active') ?? foodPledges[0] ?? null;
        const canPledgeFood =
          !activePledge &&
          ((user?.role === 'supporter' && user.status === 'verified') || user?.role === 'admin');
        const formatMonthLabel = (ym: string) => {
          const [y, m] = ym.split('-');
          const d = new Date(Number(y), Number(m) - 1, 1);
          return Number.isNaN(d.getTime())
            ? ym
            : d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        };

        return (
          <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Monthly Food Support (Lost Income Offset)</h2>
                <p className="text-xs text-muted">
                  Record pledges only (no real money). Support is never stopped automatically if attendance drops.
                </p>
              </div>
              {canPledgeFood && (
                <button
                  type="button"
                  onClick={() => setShowFoodModal(true)}
                  className="touch-target px-4 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover transition shrink-0"
                >
                  Pledge food support
                </button>
              )}
            </div>

            {!activePledge ? (
              <p className="text-sm text-muted">No active food support pledge yet.</p>
            ) : (
              (() => {
                const deliveredCount = activePledge.deliveries.filter(
                  (d) => d.status === 'delivered'
                ).length;
                const canUpdateDelivery =
                  user !== null &&
                  (user.role === 'admin' ||
                    user.id === activePledge.supporter_id ||
                    (item.responsible_supporter_id === user.id &&
                      item.responsibility_status === 'approved'));

                return (
                  <div className="space-y-4">
                    {/* Summary card */}
                    <div className="p-4 rounded-2xl border border-border bg-bg grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm">
                      <div>
                        <p className="text-xs text-muted">Items</p>
                        <p className="font-semibold">{activePledge.items_description}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted">Duration</p>
                        <p className="font-semibold">{activePledge.months_count} months</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted">Status</p>
                        <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-soft text-primary capitalize">
                          {activePledge.status}
                        </span>
                      </div>
                      <div>
                        <p className="text-xs text-muted">Progress</p>
                        <p className="font-semibold text-primary">
                          {deliveredCount} of {activePledge.months_count} months delivered
                        </p>
                      </div>
                    </div>

                    {/* Compact month rows */}
                    <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
                      {activePledge.deliveries.map((d) => {
                        const isDelivered = d.status === 'delivered';
                        const label = formatMonthLabel(d.month_label);
                        return (
                          <li
                            key={d.id}
                            className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                          >
                            <div className="flex items-center gap-3">
                              <span className="font-medium w-24">{label}</span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${
                                  isDelivered
                                    ? 'bg-soft text-primary border-[#A5D3C4]'
                                    : 'bg-[#FFF3EC] text-[#9A4212] border-[#F6D3BE]'
                                }`}
                              >
                                {d.status}
                              </span>
                            </div>

                            {canUpdateDelivery && (
                              <div>
                                {!isDelivered ? (
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => setConfirmDelivery({ id: d.id, label })}
                                    className="px-3 py-1.5 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover disabled:opacity-60 transition"
                                  >
                                    Mark delivered
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() =>
                                      void runAction(
                                        `del-${d.id}`,
                                        async () => {
                                          await apiFetch(`/food-deliveries/${d.id}`, {
                                            method: 'PATCH',
                                            body: JSON.stringify({ status: 'pending' }),
                                          });
                                        },
                                        `Marked ${label} as pending.`
                                      )
                                    }
                                    className="px-3 py-1.5 rounded-[10px] border border-border text-muted text-xs font-medium hover:bg-soft disabled:opacity-60 transition"
                                  >
                                    {busyKey === `del-${d.id}` ? 'Saving...' : 'Undo'}
                                  </button>
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })()
            )}
          </section>
        );
      })()}

      {/* Pledge Food Support Modal */}
      {showFoodModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pledge food support"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(
                'food-pledge',
                async () => {
                  await apiFetch(`/cases/${item.case_code}/food-pledges`, {
                    method: 'POST',
                    body: JSON.stringify({
                      items_description: foodItems,
                      months_count: Number(foodMonths),
                    }),
                  });
                  setShowFoodModal(false);
                },
                'Food support pledge recorded.'
              );
            }}
            className="w-full max-w-md p-6 rounded-2xl border border-border bg-card shadow-xl space-y-4"
          >
            <h3 className="text-lg font-bold">Pledge Monthly Food Support</h3>
            <div>
              <label className="block text-xs font-medium mb-1">Monthly food items *</label>
              <input
                type="text"
                required
                minLength={3}
                value={foodItems}
                onChange={(e) => setFoodItems(e.target.value)}
                className="touch-target w-full px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Duration (months) *</label>
              <input
                type="number"
                required
                min={1}
                max={24}
                value={foodMonths}
                onChange={(e) => setFoodMonths(e.target.value)}
                className="touch-target w-full px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowFoodModal(false)}
                className="touch-target px-4 py-2 rounded-[10px] border border-border text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  busyKey !== null ||
                  (respSupportType === 'selected_needs' && respSelectedNeeds.length === 0)
                }
                className="touch-target inline-flex items-center gap-1.5 px-5 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-60 transition"
              >
                {busyKey === 'food-pledge' && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{busyKey === 'food-pledge' ? 'Saving...' : 'Submit Pledge'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Mark Delivered Dialog */}
      {confirmDelivery && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delivery"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm p-6 rounded-2xl border border-border bg-card shadow-xl space-y-4">
            <h3 className="text-lg font-bold">Confirm food delivery</h3>
            <p className="text-sm text-muted">
              Mark monthly food support for <strong>{confirmDelivery.label}</strong> as delivered?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelivery(null)}
                className="touch-target px-4 py-2 rounded-[10px] border border-border text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void runAction(
                    `del-${confirmDelivery.id}`,
                    async () => {
                      await apiFetch(`/food-deliveries/${confirmDelivery.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: 'delivered' }),
                      });
                      setConfirmDelivery(null);
                    },
                    `Marked ${confirmDelivery.label} as delivered.`
                  )
                }
                className="touch-target inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-60 transition"
              >
                {busyKey === `del-${confirmDelivery.id}` && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                <span>Confirm Delivered</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* F8: Barrier-based Action Plan */}
      {item.action_tasks && item.action_tasks.length > 0 && (
        <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-3">
          <h2 className="text-lg font-bold">Barrier Action Plan</h2>
          <ul className="space-y-2">
            {item.action_tasks.map((task) => (
              <li
                key={task.id}
                className="p-3.5 rounded-2xl border border-border bg-bg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <div>
                  <p className="font-medium">{task.title}</p>
                  <p className="text-xs text-muted">
                    Barrier: {barrierLabel(task.barrier_code)} • Status: {task.status}
                    {task.note ? ` • ${task.note}` : ''}
                  </p>
                </div>
                {user && (
                  <div className="flex gap-1.5">
                    {(['pending', 'in_progress', 'completed'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() =>
                          void runAction(
                            `task-${task.id}-${st}`,
                            async () => {
                              await apiFetch(`/tasks/${task.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: st }),
                              });
                            },
                            'Task updated.'
                          )
                        }
                        className={`px-2.5 py-1 rounded-[10px] text-xs border transition disabled:opacity-60 ${
                          task.status === st
                            ? 'bg-primary text-white border-primary'
                            : 'bg-card border-border hover:bg-soft hover:border-primary/40'
                        }`}
                      >
                        {busyKey === `task-${task.id}-${st}` ? '...' : st}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* F11: Attendance Follow-up */}
      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
        <h2 className="text-lg font-bold">Monthly Attendance Follow-up</h2>
        {attendance.length === 0 ? (
          <p className="text-sm text-muted">Attendance starts after admission</p>
        ) : (
          <ul className="space-y-3">
            {attendance.map((rec) => {
              const pct = Number(rec.percentage);
              const isLow = pct < 75 || rec.alert_triggered;
              return (
                <li
                  key={rec.id}
                  className="p-4 rounded-2xl border border-border bg-bg space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold">{rec.month}</span>
                      <span className="text-xs text-muted">
                        {rec.days_present} / {rec.days_open} days
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{pct.toFixed(0)}%</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium border capitalize ${
                          rec.status === 'approved'
                            ? 'bg-soft text-primary border-[#A5D3C4]'
                            : rec.status === 'rejected'
                            ? 'bg-[#FDECEC] text-[#8F2424] border-[#F5C2C2]'
                            : 'bg-[#FFF3EC] text-[#9A4212] border-[#F6D3BE]'
                        }`}
                      >
                        {rec.status}
                      </span>
                      {rec.status === 'approved' && (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            isLow
                              ? 'bg-[#FFF3EC] text-[#9A4212] border-[#F6D3BE]'
                              : 'bg-soft text-primary border-[#A5D3C4]'
                          }`}
                        >
                          {isLow && <AlertTriangle className="w-3 h-3 shrink-0" />}
                          <span>{isLow ? 'Needs follow-up' : 'Good'}</span>
                        </span>
                      )}
                      {rec.proof_url && (
                        <a
                          href={rec.proof_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs underline text-primary"
                        >
                          Proof
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-card border border-border overflow-hidden">
                    <div
                      className={`h-full transition-all ${isLow ? 'bg-accent' : 'bg-primary'}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {((user?.role === 'supporter' &&
          user.status === 'verified' &&
          item.responsible_supporter_id === user.id) ||
          user?.role === 'admin') && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(
                'save-att',
                async () => {
                  const fd = new FormData();
                  fd.append('month', attMonth);
                  fd.append('days_open', attOpen);
                  fd.append('days_present', attPresent);
                  if (attProofFile) fd.append('file', attProofFile);
                  await apiFetch(`/cases/${item.case_code}/attendance`, {
                    method: 'POST',
                    body: fd,
                  });
                  setAttProofFile(null);
                },
                'Attendance submitted for admin approval.'
              );
            }}
            className="p-4 rounded-2xl border border-border bg-bg space-y-3"
          >
            <h3 className="text-sm font-bold">Submit Monthly Attendance (with Proof)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={attMonth}
                onChange={(e) => setAttMonth(e.target.value)}
                placeholder="YYYY-MM"
                className="touch-target px-3 py-2 rounded-[10px] border border-border bg-card text-sm"
              />
              <input
                type="number"
                required
                min={1}
                max={31}
                value={attOpen}
                onChange={(e) => setAttOpen(e.target.value)}
                placeholder="Days open"
                className="touch-target px-3 py-2 rounded-[10px] border border-border bg-card text-sm"
              />
              <input
                type="number"
                required
                min={0}
                max={31}
                value={attPresent}
                onChange={(e) => setAttPresent(e.target.value)}
                placeholder="Days present"
                className="touch-target px-3 py-2 rounded-[10px] border border-border bg-card text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                Attendance proof file (private storage) *
              </label>
              <input
                type="file"
                required
                onChange={(e) => setAttProofFile(e.target.files?.[0] ?? null)}
                className="text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busyKey !== null}
              className="touch-target inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover disabled:opacity-60 transition"
            >
              {busyKey === 'save-att' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{busyKey === 'save-att' ? 'Submitting...' : 'Submit Attendance'}</span>
            </button>
          </form>
        )}
      </section>

      {/* F6: Status Timeline */}
      {item.status_events && item.status_events.length > 0 && (
        <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-3">
          <h2 className="text-lg font-bold">Status Timeline</h2>
          <ol className="space-y-2 border-l-2 border-primary/40 pl-4">
            {item.status_events.map((ev) => (
              <li key={ev.id} className="text-sm">
                <p className="font-semibold">
                  {ev.from_status ? `${ev.from_status} → ` : ''}
                  {ev.to_status}{' '}
                  <span className="text-xs font-normal text-muted">
                    ({ev.actor_role} • {new Date(ev.created_at).toLocaleDateString()})
                  </span>
                </p>
                {ev.note && <p className="text-xs text-muted">{ev.note}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* F10: Moving to a new area? (Transfer) */}
      {user && (() => {
        const hasPendingTransfer = transfers.some((tr) => tr.status === 'pending');
        const isFamilyOwner =
          user.role === 'family' && item.visibility_level === 'approved_identity';
        const isApprovedSupporter =
          user.role === 'supporter' &&
          user.status === 'verified' &&
          item.responsible_supporter_id === user.id;
        const canRequestTransfer =
          !hasPendingTransfer &&
          (user.role === 'admin' || isFamilyOwner || isApprovedSupporter);
        const otherDistricts = (lookups?.districts ?? []).filter((d) => d.code !== item.district);

        return (
          <>
            <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">Moving to a new area?</h2>
                  <p className="text-xs text-muted">
                    The case, history and support move with the child. Current district:{' '}
                    <strong className="text-text">{districtLabel(item.district)}</strong>
                  </p>
                </div>
                {canRequestTransfer && (
                  <button
                    type="button"
                    onClick={() => {
                      if (otherDistricts[0]) setTransferDistrict(otherDistricts[0].code);
                      setShowTransferModal(true);
                    }}
                    className="touch-target px-4 py-2 rounded-[10px] border border-primary text-primary text-xs font-medium hover:bg-soft transition shrink-0"
                  >
                    Request transfer
                  </button>
                )}
              </div>

              {transfers.length > 0 && (
                <ul className="space-y-2 text-sm">
                  {transfers.map((tr) => (
                    <li
                      key={tr.id}
                      className="p-3.5 rounded-2xl border border-border bg-bg flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">
                            {districtLabel(tr.from_district)} → {districtLabel(tr.to_district)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-medium border capitalize ${
                              tr.status === 'approved'
                                ? 'bg-soft text-primary border-[#A5D3C4]'
                                : tr.status === 'rejected'
                                ? 'bg-[#FDECEC] text-[#8F2424] border-[#F5C2C2]'
                                : 'bg-[#FFF3EC] text-[#9A4212] border-[#F6D3BE]'
                            }`}
                          >
                            {tr.status}
                          </span>
                        </div>
                        <p className="text-xs text-muted">
                          {tr.reason}
                          {tr.expected_date ? ` • Expected: ${tr.expected_date}` : ''}
                        </p>
                      </div>
                      {user.role === 'admin' && tr.status === 'pending' && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() =>
                              void runAction(
                                `tr-app-${tr.id}`,
                                async () => {
                                  await apiFetch(`/admin/transfers/${tr.id}/review`, {
                                    method: 'POST',
                                    body: JSON.stringify({ decision: 'approve' }),
                                  });
                                },
                                'Transfer approved.'
                              )
                            }
                            className="px-3 py-1.5 rounded-[10px] bg-primary text-white text-xs hover:bg-primary-hover disabled:opacity-60 transition"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() =>
                              void runAction(
                                `tr-rej-${tr.id}`,
                                async () => {
                                  await apiFetch(`/admin/transfers/${tr.id}/review`, {
                                    method: 'POST',
                                    body: JSON.stringify({ decision: 'reject' }),
                                  });
                                },
                                'Transfer rejected.'
                              )
                            }
                            className="px-3 py-1.5 rounded-[10px] border border-[#F5C2C2] text-[#8F2424] text-xs hover:bg-[#FDECEC] disabled:opacity-60 transition"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Request Transfer Modal */}
            {showTransferModal && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Request transfer"
                className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(
                      'req-transfer',
                      async () => {
                        await apiFetch(`/cases/${item.case_code}/transfers`, {
                          method: 'POST',
                          body: JSON.stringify({
                            to_district: transferDistrict,
                            reason: transferReason,
                            expected_date: transferExpectedDate || null,
                          }),
                        });
                        setTransferReason('');
                        setTransferExpectedDate('');
                        setShowTransferModal(false);
                      },
                      'Transfer requested.'
                    );
                  }}
                  className="w-full max-w-md p-6 rounded-2xl border border-border bg-card shadow-xl space-y-4"
                >
                  <h3 className="text-lg font-bold">Request Transfer</h3>
                  <p className="text-xs text-muted">
                    Current district: <strong>{districtLabel(item.district)}</strong>
                  </p>
                  <div>
                    <label className="block text-xs font-medium mb-1">New district *</label>
                    <select
                      required
                      value={transferDistrict}
                      onChange={(e) => setTransferDistrict(e.target.value)}
                      className="touch-target w-full px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
                    >
                      {otherDistricts.map((d) => (
                        <option key={d.code} value={d.code}>
                          {lang === 'bn' ? d.name_bn : d.name_en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Reason *</label>
                    <textarea
                      rows={3}
                      required
                      minLength={3}
                      placeholder="Why is the child moving to this district?"
                      value={transferReason}
                      onChange={(e) => setTransferReason(e.target.value)}
                      className="w-full px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Expected move date</label>
                    <input
                      type="date"
                      value={transferExpectedDate}
                      onChange={(e) => setTransferExpectedDate(e.target.value)}
                      className="touch-target w-full px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowTransferModal(false)}
                      className="touch-target px-4 py-2 rounded-[10px] border border-border text-sm"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busyKey !== null}
                      className="touch-target inline-flex items-center gap-1.5 px-5 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-60 transition"
                    >
                      {busyKey === 'req-transfer' && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{busyKey === 'req-transfer' ? 'Submitting...' : 'Submit Request'}</span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </>
        );
      })()}

      {/* Sticky bottom bar for Supporters */}
      {user?.role === 'supporter' && item.status === 'verified' && (
        <div className="sticky bottom-4 z-30 p-4 rounded-2xl border border-primary/30 bg-card/95 backdrop-blur-xs shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <div>
              <span className="text-xs text-muted block">
                {lang === 'bn' ? 'মাসিক মোট' : 'Monthly total'}
              </span>
              <strong className="text-primary">৳{monthlyTotal.toLocaleString()}/mo</strong>
            </div>
            <div>
              <span className="text-xs text-muted block">
                {lang === 'bn' ? 'এককালীন মোট' : 'One-time total'}
              </span>
              <strong className="text-text">৳{oneTimeTotal.toLocaleString()}</strong>
            </div>
          </div>

          {!myRespReq && item.responsibility_status !== 'approved' ? (
            <button
              type="button"
              onClick={() => setShowRespModal(true)}
              className="touch-target px-5 py-2.5 rounded-[10px] bg-primary text-white text-sm font-semibold hover:bg-primary-hover transition shrink-0"
            >
              {lang === 'bn' ? 'দায়িত্ব নিন' : 'Take responsibility'}
            </button>
          ) : (
            <span className="px-3 py-1.5 rounded-full bg-soft text-primary text-xs font-semibold capitalize">
              {myRespReq ? `Request ${myRespReq.status}` : 'Responsibility assigned'}
            </span>
          )}
        </div>
      )}

      {/* Confirm Pledge Modal */}
      {confirmPledge && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm pledge"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-primary">
              {lang === 'bn' ? 'প্রতিশ্রুতি নিশ্চিত করুন' : 'Confirm your pledge'}
            </h3>
            <p className="text-sm text-text">
              <strong>{confirmPledge.label}:</strong>{' '}
              ৳{confirmPledge.amount.toLocaleString()}
              {confirmPledge.frequency === 'monthly' && confirmPledge.months
                ? ` / মাস × ${confirmPledge.months} মাস`
                : ''}
            </p>
            <p className="text-xs text-muted">প্রতিশ্রুতি (ডেমো, টাকা লেনদেন হয় না)</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmPledge(null)}
                className="touch-target px-4 py-2 rounded-[10px] border border-border bg-bg text-sm font-medium hover:bg-soft"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => {
                  const target = confirmPledge;
                  setConfirmPledge(null);
                  void runAction(
                    `pledge-${target.needId}`,
                    async () => {
                      await apiFetch(`/cases/${item.case_code}/pledges`, {
                        method: 'POST',
                        body: JSON.stringify({
                          need_id: target.needId,
                          amount: target.amount,
                          months: target.months,
                        }),
                      });
                      setPledgeAmounts((prev) => ({ ...prev, [target.needId]: '' }));
                      setPledgeMonths((prev) => ({ ...prev, [target.needId]: '' }));
                    },
                    'প্রতিশ্রুতি সংরক্ষণ করা হয়েছে।'
                  );
                }}
                className="touch-target px-4 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-60"
              >
                {lang === 'bn' ? 'নিশ্চিত করুন' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating toast so action feedback is visible anywhere on the page */}
      {(actionMsg || actionErr) && (
        <div
          role={actionErr ? 'alert' : 'status'}
          className={`fixed bottom-5 right-5 z-50 max-w-sm p-4 rounded-2xl border shadow-lg flex items-center justify-between gap-3 text-sm ${
            actionErr
              ? 'border-[#F5C2C2] bg-[#FDECEC] text-[#8F2424]'
              : 'border-primary bg-soft text-primary'
          }`}
        >
          <span className="font-medium">{actionErr || actionMsg}</span>
          <button
            type="button"
            onClick={() => {
              setActionMsg(null);
              setActionErr(null);
            }}
            className="text-xs underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
