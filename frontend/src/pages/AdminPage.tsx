import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { CaseCard } from '../components/CaseCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatDhakaDateTime } from '../lib/date';
import { formatRefCode, getCaseDisplayLabel } from '../lib/caseLabel';
import type {
  AttendanceRecord,
  CaseConfirmation,
  CaseItem,
  CaseQuestion,
  CaseTransfer,
  ChildReport,
  IdentityAuditLog,
  ResponsibilityRequest,
  User,
} from '../types';

type AdminTab =
  | 'requests'
  | 'verification'
  | 'questions'
  | 'reports'
  | 'transfers'
  | 'users'
  | 'audit'
  | 'cases';

export function AdminConsole() {
  const { lang, districtLabel } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const validTabs: AdminTab[] = [
    'requests',
    'verification',
    'questions',
    'reports',
    'transfers',
    'users',
    'cases',
    'audit',
  ];
  const rawTab = searchParams.get('tab') as AdminTab | null;
  const [tab, setTabState] = useState<AdminTab>(
    rawTab && validTabs.includes(rawTab) ? rawTab : 'requests'
  );
  const setTab = (next: AdminTab) => {
    setTabState(next);
    setSearchParams({ tab: next });
  };
  useEffect(() => {
    if (rawTab && validTabs.includes(rawTab)) {
      setTabState(rawTab);
    }
  }, [rawTab]);
  const [queue, setQueue] = useState<CaseItem[]>([]);
  const [unclaimed, setUnclaimed] = useState<CaseItem[]>([]);
  const [respRequests, setRespRequests] = useState<ResponsibilityRequest[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [auditLogs, setAuditLogs] = useState<IdentityAuditLog[]>([]);
  const [reports, setReports] = useState<ChildReport[]>([]);
  const [questions, setQuestions] = useState<CaseQuestion[]>([]);
  const [transfers, setTransfers] = useState<CaseTransfer[]>([]);
  const [confirmations, setConfirmations] = useState<CaseConfirmation[]>([]);
  const [pendingAttendance, setPendingAttendance] = useState<AttendanceRecord[]>([]);
  const [allCases, setAllCases] = useState<CaseItem[]>([]);

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [respReasons, setRespReasons] = useState<Record<string, string>>({});
  const [propMonthly, setPropMonthly] = useState<Record<string, string>>({});
  const [propOneTime, setPropOneTime] = useState<Record<string, string>>({});
  const [proofNotes, setProofNotes] = useState<Record<string, string>>({});
  const [verifyNote, setVerifyNote] = useState('Verified after document & community check');
  const [storyPiiChecked, setStoryPiiChecked] = useState(true);
  const [convertingReport, setConvertingReport] = useState<ChildReport | null>(null);
  const [convChildName, setConvChildName] = useState('');
  const [convAge, setConvAge] = useState('9');
  const [convPhone, setConvPhone] = useState('+8801000000000');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadAdminData = async (silent = false) => {
    if (!user || user.role !== 'admin') return;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [q, unc, rr, us, logs, reps, qs, trs, confs, atts, casesList] = await Promise.all([
        apiFetch<CaseItem[]>('/cases/queue'),
        apiFetch<CaseItem[]>('/admin/unclaimed-cases'),
        apiFetch<ResponsibilityRequest[]>('/admin/responsibility-requests?status=pending'),
        apiFetch<User[]>('/admin/users'),
        apiFetch<IdentityAuditLog[]>('/admin/audit-logs'),
        apiFetch<ChildReport[]>('/reports'),
        apiFetch<CaseQuestion[]>('/admin/questions'),
        apiFetch<CaseTransfer[]>('/admin/transfers'),
        apiFetch<CaseConfirmation[]>('/admin/confirmations'),
        apiFetch<AttendanceRecord[]>('/admin/attendance'),
        apiFetch<CaseItem[]>('/cases'),
      ]);
      setQueue(q);
      setUnclaimed(unc);
      setRespRequests(rr);
      setUsers(us);
      setAuditLogs(logs);
      setReports(reps);
      setQuestions(qs);
      setTransfers(trs);
      setConfirmations(confs);
      setPendingAttendance(atts);
      setAllCases(casesList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdminData();
    const onFocus = () => void loadAdminData(true);
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(() => void loadAdminData(true), 60000);
    // Refresh messages every 10 seconds
    const msgTimer = window.setInterval(() => {
      apiFetch<CaseQuestion[]>('/admin/questions')
        .then((qs) => setQuestions(qs))
        .catch(() => undefined);
    }, 10000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
      window.clearInterval(msgTimer);
    };
  }, [user?.id]);

  if (!user || user.role !== 'admin') return <Navigate to="/dashboard" replace />;

  const runAdminAction = async (fn: () => Promise<void>, okText: string) => {
    setError(null);
    setSuccessMsg(null);
    try {
      await fn();
      setSuccessMsg(okText);
      await loadAdminData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const unreadMessagesCount = questions.filter((q) => !q.admin_seen_at || !q.admin_reply).length;
  const openReportsCount = reports.filter((r) => r.status === 'open' || r.status === 'assigned').length;
  const pendingTransfersCount = transfers.filter((t) => t.status === 'pending').length;
  const pendingUsersCount = users.filter((u) => u.status === 'pending').length;

  const tabs: { key: AdminTab; label: string; count: number }[] = [
    { key: 'requests', label: 'Requests', count: respRequests.length },
    {
      key: 'verification',
      label: 'Verification',
      count: queue.length + confirmations.length + pendingAttendance.length,
    },
    { key: 'questions', label: 'Messages', count: unreadMessagesCount },
    { key: 'reports', label: 'Reports', count: openReportsCount },
    { key: 'transfers', label: 'Transfers', count: pendingTransfersCount },
    { key: 'users', label: 'Users', count: pendingUsersCount },
    { key: 'cases', label: 'All cases', count: allCases.length },
    { key: 'audit', label: 'Audit log', count: auditLogs.length },
  ];

  return (
    <div className="space-y-6">
      <div className="p-6 sm:p-8 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-soft text-primary mb-2">
            Admin
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold">
            {lang === 'bn' ? 'অ্যাডমিন কনসোল' : 'Admin Console'}
          </h1>
          <p className="text-sm text-muted mt-1">
            {lang === 'bn'
              ? 'অ্যাকাউন্ট ও কেস যাচাই, দায়িত্ব অনুমোদন এবং অডিট লগ পরিচালনা করুন।'
              : 'Live Supabase queues: verify accounts and cases, review requests, and reply to supporters.'}
          </p>
        </div>
        <Link
          to="/cases"
          className="touch-target px-4 py-2.5 rounded-[10px] border border-primary text-primary text-sm font-medium hover:bg-soft transition inline-flex items-center"
        >
          {lang === 'bn' ? 'সকল কেস দেখুন' : 'Browse All Cases'}
        </Link>
      </div>

      {/* 7 Tabs with live pending counts */}
      <div role="tablist" aria-label="Admin sections" className="flex flex-wrap gap-2">
        {tabs.map((tItem) => (
          <button
            key={tItem.key}
            role="tab"
            type="button"
            aria-selected={tab === tItem.key}
            onClick={() => setTab(tItem.key)}
            className={`touch-target inline-flex items-center gap-2 px-4 py-2 rounded-[10px] border text-sm font-medium transition ${
              tab === tItem.key
                ? 'bg-primary text-white border-primary'
                : 'bg-card border-border text-text hover:bg-soft'
            }`}
          >
            <span>{tItem.label}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                tab === tItem.key ? 'bg-white/20 text-white' : 'bg-soft text-primary'
              }`}
            >
              {tItem.count}
            </span>
          </button>
        ))}
      </div>

      {successMsg && (
        <div className="p-4 rounded-2xl border border-primary bg-soft text-primary text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {error && <ErrorState message={error} onRetry={() => void loadAdminData()} />}
      {loading && <LoadingState />}

      {/* 1. Requests */}
      {!loading && tab === 'requests' && (
        <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
          <h2 className="text-xl font-bold">Pending Responsibility Requests</h2>
          {respRequests.length === 0 ? (
            <EmptyState message="No pending responsibility requests." />
          ) : (
            <div className="space-y-3">
              {respRequests.map((rr) => (
                <div
                  key={rr.id}
                  className="p-4 rounded-xl border border-border bg-bg space-y-3 text-sm"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                    <p>
                      <strong>Case:</strong>{' '}
                      <Link
                        to={`/cases/${rr.case_code}`}
                        className="font-mono font-bold text-primary underline"
                      >
                        {rr.case_code || 'Case'}
                      </Link>
                    </p>
                    <p>
                      <strong>Applicant:</strong> {rr.full_name || rr.supporter_name || 'Supporter'} (
                      {rr.phone || 'No phone'})
                    </p>
                    <p>
                      <strong>Occupation / Org:</strong> {rr.occupation_or_org || 'N/A'}
                    </p>
                    <p>
                      <strong>Support:</strong> {rr.support_type} • {rr.duration_months} months
                    </p>
                    <p>
                      <strong>Offered:</strong>{' '}
                      {rr.offered_monthly_amount
                        ? `৳${Number(rr.offered_monthly_amount).toLocaleString()}/mo`
                        : ''}
                      {rr.offered_monthly_amount && rr.offered_one_time_amount ? ' + ' : ''}
                      {rr.offered_one_time_amount
                        ? `৳${Number(rr.offered_one_time_amount).toLocaleString()} one-time`
                        : ''}
                      {!rr.offered_monthly_amount && !rr.offered_one_time_amount && rr.monthly_cost
                        ? `৳${Number(rr.monthly_cost).toLocaleString()}/mo`
                        : ''}{' '}
                      • Total: ৳{Number(rr.offered_amount || rr.total_cost || 0).toLocaleString()}
                    </p>
                    <p>
                      <strong>Privacy consent:</strong> {rr.privacy_consent ? 'Yes' : 'No'}
                    </p>
                    <p>
                      <strong>{lang === 'bn' ? 'জমার সময়:' : 'Submitted:'}</strong>{' '}
                      {formatDhakaDateTime(rr.created_at, lang)}
                    </p>
                  </div>
                  {rr.note && (
                    <p className="text-xs text-muted">
                      <strong>Note:</strong> {rr.note}
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      step={1}
                      placeholder="Propose monthly BDT (optional)"
                      value={propMonthly[rr.id] ?? ''}
                      onChange={(e) =>
                        setPropMonthly((prev) => ({ ...prev, [rr.id]: e.target.value }))
                      }
                      className="touch-target px-3 py-1.5 rounded-[10px] border border-border bg-card text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      step={1}
                      placeholder="Propose one-time BDT (optional)"
                      value={propOneTime[rr.id] ?? ''}
                      onChange={(e) =>
                        setPropOneTime((prev) => ({ ...prev, [rr.id]: e.target.value }))
                      }
                      className="touch-target px-3 py-1.5 rounded-[10px] border border-border bg-card text-xs"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      placeholder="Note / reason (required to propose or reject)"
                      value={respReasons[rr.id] ?? ''}
                      onChange={(e) =>
                        setRespReasons((prev) => ({ ...prev, [rr.id]: e.target.value }))
                      }
                      className="touch-target flex-1 px-3 py-1.5 rounded-[10px] border border-border bg-card text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void runAdminAction(async () => {
                            await apiFetch(`/admin/responsibility-requests/${rr.id}/review`, {
                              method: 'POST',
                              body: JSON.stringify({
                                decision: 'approve',
                                note: respReasons[rr.id] || 'Approved by admin',
                              }),
                            });
                          }, `Responsibility approved for ${rr.case_code}.`)
                        }
                        className="touch-target px-4 py-2 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover transition"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAdminAction(async () => {
                            const pm = propMonthly[rr.id]?.trim() ? Number(propMonthly[rr.id]) : null;
                            const po = propOneTime[rr.id]?.trim() ? Number(propOneTime[rr.id]) : null;
                            await apiFetch(`/admin/responsibility-requests/${rr.id}/review`, {
                              method: 'POST',
                              body: JSON.stringify({
                                decision: 'propose',
                                proposed_monthly_amount: pm,
                                proposed_one_time_amount: po,
                                note: respReasons[rr.id] || '',
                              }),
                            });
                          }, `Amount proposal sent for ${rr.case_code}.`)
                        }
                        className="touch-target px-4 py-2 rounded-[10px] border border-primary text-primary text-xs font-medium hover:bg-soft transition"
                      >
                        Propose amount
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAdminAction(async () => {
                            await apiFetch(`/admin/responsibility-requests/${rr.id}/review`, {
                              method: 'POST',
                              body: JSON.stringify({
                                decision: 'reject',
                                note: respReasons[rr.id] || 'Declined by admin',
                              }),
                            });
                          }, `Responsibility declined for ${rr.case_code}.`)
                        }
                        className="touch-target px-4 py-2 rounded-[10px] border border-[#F5C2C2] text-[#8F2424] text-xs font-medium hover:bg-[#FDECEC] transition"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 2. Verification */}
      {!loading && tab === 'verification' && (
        <div className="space-y-6">
          <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-xl font-bold">Case Verification Queue</h2>
              <input
                type="text"
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="Verification or rejection reason"
                className="touch-target px-3 py-1.5 rounded-[10px] border border-border bg-bg text-xs w-full sm:w-80"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={storyPiiChecked}
                onChange={(e) => setStoryPiiChecked(e.target.checked)}
                className="w-4 h-4 accent-primary"
              />
              <span>Confirmed story contains no identifying details before publishing</span>
            </label>
            {queue.length === 0 ? (
              <EmptyState message="No submitted cases waiting for verification." />
            ) : (
              <div className="space-y-3">
                {queue.map((c) => (
                  <div
                    key={c.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/cases/${c.case_code}?from=admin&tab=verification`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/cases/${c.case_code}?from=admin&tab=verification`);
                      }
                    }}
                    className="p-4 rounded-xl border border-border bg-bg hover:border-primary/50 hover:bg-soft/30 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
                  >
                    <div className="text-sm">
                      <span className="font-bold text-primary underline">
                        {getCaseDisplayLabel(c, 'admin', lang, districtLabel)}
                      </span>
                      <span className="block font-mono text-[11px] text-muted mt-0.5">
                        {formatRefCode(c.case_code, lang)} • Age {c.age} • {c.target_class} •{' '}
                        {districtLabel(c.district)}
                        {c.upazila ? ` (${c.upazila})` : ''}
                      </span>
                    </div>
                    <div
                      className="flex gap-2 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void runAdminAction(async () => {
                            await apiFetch(`/cases/${c.case_code}/verify`, {
                              method: 'POST',
                              body: JSON.stringify({
                                decision: 'verify',
                                note: verifyNote,
                                story_pii_checked: storyPiiChecked,
                              }),
                            });
                          }, `Case ${c.case_code} verified.`)
                        }
                        className="touch-target px-4 py-2 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover transition"
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAdminAction(async () => {
                            await apiFetch(`/cases/${c.case_code}/verify`, {
                              method: 'POST',
                              body: JSON.stringify({
                                decision: 'reject',
                                note: verifyNote,
                                story_pii_checked: true,
                              }),
                            });
                          }, `Case ${c.case_code} rejected.`)
                        }
                        className="touch-target px-4 py-2 rounded-[10px] border border-[#F5C2C2] text-[#8F2424] text-xs font-medium hover:bg-[#FDECEC] transition"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
            <h2 className="text-xl font-bold">
              Pending Admission & Fee Proofs — {confirmations.length}
            </h2>
            {confirmations.length === 0 ? (
              <EmptyState message="No admission or fee proofs waiting for review." />
            ) : (
              <div className="space-y-3">
                {confirmations.map((conf) => (
                  <div
                    key={conf.id}
                    className="p-4 rounded-xl border border-border bg-bg space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div>
                        <Link
                          to={`/cases/${conf.case_code || ''}`}
                          className="font-mono font-bold text-primary underline"
                        >
                          {conf.case_code || conf.case_id}
                        </Link>{' '}
                        • <span className="capitalize font-medium">{conf.confirmation_type}</span> •{' '}
                        {conf.school_name}
                      </div>
                      {conf.proof_url && (
                        <a
                          href={conf.proof_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-primary underline"
                        >
                          View proof file
                        </a>
                      )}
                    </div>
                    {conf.note && <p className="text-xs text-muted">Note: {conf.note}</p>}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        placeholder="Decision note (optional)"
                        value={proofNotes[conf.id] ?? ''}
                        onChange={(e) =>
                          setProofNotes((prev) => ({ ...prev, [conf.id]: e.target.value }))
                        }
                        className="touch-target flex-1 px-3 py-1.5 rounded-[10px] border border-border bg-card text-xs"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void runAdminAction(async () => {
                              await apiFetch(`/admin/confirmations/${conf.id}/review`, {
                                method: 'POST',
                                body: JSON.stringify({
                                  decision: 'approve',
                                  note: proofNotes[conf.id] || undefined,
                                }),
                              });
                            }, `Proof approved for ${conf.case_code || 'case'}.`)
                          }
                          className="touch-target px-4 py-2 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover transition"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runAdminAction(async () => {
                              await apiFetch(`/admin/confirmations/${conf.id}/review`, {
                                method: 'POST',
                                body: JSON.stringify({
                                  decision: 'reject',
                                  note: proofNotes[conf.id] || 'Rejected by admin',
                                }),
                              });
                            }, `Proof rejected for ${conf.case_code || 'case'}.`)
                          }
                          className="touch-target px-4 py-2 rounded-[10px] border border-[#F5C2C2] text-[#8F2424] text-xs font-medium hover:bg-[#FDECEC] transition"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
            <h2 className="text-xl font-bold">
              Pending Attendance Submissions — {pendingAttendance.length}
            </h2>
            {pendingAttendance.length === 0 ? (
              <EmptyState message="No attendance submissions waiting for review." />
            ) : (
              <div className="space-y-3">
                {pendingAttendance.map((att) => {
                  const pct =
                    att.days_open > 0 ? Math.round((att.days_present / att.days_open) * 100) : 0;
                  return (
                    <div
                      key={att.id}
                      className="p-4 rounded-xl border border-border bg-bg space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <div>
                          <Link
                            to={`/cases/${att.case_code || ''}`}
                            className="font-mono font-bold text-primary underline"
                          >
                            {att.case_code || att.case_id}
                          </Link>{' '}
                          • <span className="font-medium">{att.month}</span> • {att.days_present}/
                          {att.days_open} days ({pct}%)
                        </div>
                        {att.proof_url && (
                          <a
                            href={att.proof_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-medium text-primary underline"
                          >
                            View proof file
                          </a>
                        )}
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          placeholder="Decision note (optional)"
                          value={proofNotes[att.id] ?? ''}
                          onChange={(e) =>
                            setProofNotes((prev) => ({ ...prev, [att.id]: e.target.value }))
                          }
                          className="touch-target flex-1 px-3 py-1.5 rounded-[10px] border border-border bg-card text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void runAdminAction(async () => {
                                await apiFetch(`/admin/attendance/${att.id}/review`, {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    decision: 'approve',
                                    note: proofNotes[att.id] || undefined,
                                  }),
                                });
                              }, `Attendance approved for ${att.case_code || 'case'}.`)
                            }
                            className="touch-target px-4 py-2 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover transition"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void runAdminAction(async () => {
                                await apiFetch(`/admin/attendance/${att.id}/review`, {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    decision: 'reject',
                                    note: proofNotes[att.id] || 'Rejected by admin',
                                  }),
                                });
                              }, `Attendance rejected for ${att.case_code || 'case'}.`)
                            }
                            className="touch-target px-4 py-2 rounded-[10px] border border-[#F5C2C2] text-[#8F2424] text-xs font-medium hover:bg-[#FDECEC] transition"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
            <h2 className="text-xl font-bold">
              Unclaimed Verified Cases (7+ days) — {unclaimed.length}
            </h2>
            {unclaimed.length === 0 ? (
              <EmptyState message="No unclaimed verified cases over 7 days." />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {unclaimed.map((c) => (
                  <CaseCard key={c.id} item={c} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 3. Messages (Supporter-to-Admin) */}
      {!loading && tab === 'questions' && (
        <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold">
              {lang === 'bn' ? 'বার্তা (সহায়তাকারী)' : 'Messages'}
            </h2>
            <span className="px-2.5 py-1 rounded-full bg-soft text-primary text-xs font-semibold">
              {lang === 'bn' ? `অপঠিত / বাকি: ${unreadMessagesCount}` : `Unread / pending: ${unreadMessagesCount}`}
            </span>
          </div>
          {questions.length === 0 ? (
            <EmptyState message={lang === 'bn' ? 'এখনো কোনো বার্তা নেই।' : 'No messages yet.'} />
          ) : (
            <div className="space-y-3">
              {questions.map((q) => {
                const statusLabel = q.admin_reply
                  ? lang === 'bn'
                    ? 'উত্তর দেওয়া হয়েছে'
                    : 'Replied'
                  : q.admin_seen_at
                  ? lang === 'bn'
                    ? 'দেখা হয়েছে'
                    : 'Seen'
                  : lang === 'bn'
                  ? 'পাঠানো হয়েছে'
                  : 'Sent';
                return (
                  <div key={q.id} className="p-4 rounded-xl border border-border bg-bg space-y-2 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <span className="flex flex-wrap items-center gap-2">
                        <strong className="text-text">{q.supporter_name || 'Supporter'}</strong>
                        <span>•</span>
                        <Link
                          to={`/cases/${q.case_code}`}
                          className="font-mono font-bold text-primary underline"
                        >
                          {q.case_code || 'Case'}
                        </Link>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            q.admin_reply
                              ? 'bg-soft text-primary'
                              : q.admin_seen_at
                              ? 'bg-[#EAF2FB] text-[#174E86]'
                              : 'bg-[#FFF5EB] text-[#9A4B16]'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </span>
                      <span>{formatDhakaDateTime(q.created_at, lang)}</span>
                    </div>
                    <p className="font-medium text-text">{q.message}</p>
                    {q.admin_reply ? (
                      <div className="pt-1.5 border-t border-border/60 text-xs space-y-0.5">
                        <p className="text-primary font-medium">
                          {lang === 'bn' ? 'উত্তর:' : 'Replied:'} {q.admin_reply}
                        </p>
                        {q.replied_at && (
                          <p className="text-[11px] text-muted">
                            {formatDhakaDateTime(q.replied_at, lang)}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          placeholder={
                            lang === 'bn' ? 'সহায়তাকারীকে উত্তর লিখুন...' : 'Write a reply to the supporter...'
                          }
                          value={replyDrafts[q.id] ?? ''}
                          onFocus={() => {
                            if (!q.admin_seen_at) {
                              apiFetch<CaseQuestion>(`/admin/questions/${q.id}/seen`, { method: 'POST' })
                                .then((updated) =>
                                  setQuestions((prev) =>
                                    prev.map((x) => (x.id === updated.id ? updated : x))
                                  )
                                )
                                .catch(() => undefined);
                            }
                          }}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          className="touch-target flex-1 px-3 py-1.5 rounded-[10px] border border-border bg-card text-xs"
                        />
                        {!q.admin_seen_at && (
                          <button
                            type="button"
                            onClick={() =>
                              void runAdminAction(async () => {
                                await apiFetch(`/admin/questions/${q.id}/seen`, { method: 'POST' });
                              }, lang === 'bn' ? 'দেখা হয়েছে হিসেবে চিহ্নিত।' : 'Marked as seen.')
                            }
                            className="touch-target px-3 py-1.5 rounded-[10px] border border-border bg-card text-xs font-medium hover:bg-soft transition"
                          >
                            {lang === 'bn' ? 'দেখা হয়েছে' : 'Mark seen'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!(replyDrafts[q.id] || '').trim()}
                          onClick={() =>
                            void runAdminAction(async () => {
                              const reply = (replyDrafts[q.id] || '').trim();
                              await apiFetch(`/admin/questions/${q.id}/reply`, {
                                method: 'POST',
                                body: JSON.stringify({ reply }),
                              });
                              setReplyDrafts((prev) => ({ ...prev, [q.id]: '' }));
                            }, lang === 'bn' ? 'উত্তর পাঠানো হয়েছে।' : 'Reply sent to supporter.')
                          }
                          className="touch-target px-4 py-1.5 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover disabled:opacity-50 transition"
                        >
                          {lang === 'bn' ? 'উত্তর পাঠান' : 'Send Reply'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 4. Reports */}
      {!loading && tab === 'reports' && (
        <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
          <h2 className="text-xl font-bold">Reported Children</h2>
          {reports.length === 0 ? (
            <EmptyState message="No child reports yet." />
          ) : (
            <div className="space-y-3">
              {reports.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-xl border border-border bg-bg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
                >
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {districtLabel(r.district)} {r.area ? `• ${r.area}` : ''} •{' '}
                      <span className="capitalize text-primary">{r.status}</span>
                    </p>
                    <p className="text-xs text-muted">{r.description}</p>
                    <p className="text-xs text-muted">
                      Reporter: {r.reporter_name || 'User'}
                      {r.assigned_to_name ? ` • Assigned to: ${r.assigned_to_name}` : ''}
                      {r.converted_case_code ? ` • Case: ${r.converted_case_code}` : ''}
                    </p>
                  </div>
                  {(r.status === 'open' || r.status === 'assigned') && (
                    <div className="flex flex-wrap gap-2 shrink-0">
                      {r.status === 'open' && (
                        <button
                          type="button"
                          onClick={() =>
                            void runAdminAction(async () => {
                              await apiFetch(`/reports/${r.id}/assign`, {
                                method: 'POST',
                                body: JSON.stringify({}),
                              });
                            }, 'Report assigned for follow-up.')
                          }
                          className="touch-target px-3 py-1.5 rounded-[10px] border border-primary text-primary text-xs font-medium hover:bg-soft transition"
                        >
                          Assign
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConvertingReport(r)}
                        className="touch-target px-3 py-1.5 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover transition"
                      >
                        Create case
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAdminAction(async () => {
                            await apiFetch(`/reports/${r.id}/close`, { method: 'POST' });
                          }, 'Report closed.')
                        }
                        className="touch-target px-3 py-1.5 rounded-[10px] border border-border text-muted text-xs font-medium hover:bg-soft transition"
                      >
                        Close
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {convertingReport && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAdminAction(async () => {
                  await apiFetch(`/reports/${convertingReport.id}/convert`, {
                    method: 'POST',
                    body: JSON.stringify({
                      child_name: convChildName,
                      age: Number(convAge),
                      gender: 'boy',
                      upazila: convertingReport.area || 'Reported Area',
                      guardian_phone: convPhone,
                      target_class: 'Class 2',
                      primary_barrier: 'cost',
                    }),
                  });
                  setConvertingReport(null);
                  setConvChildName('');
                }, 'Report converted to a child case.');
              }}
              className="p-4 rounded-xl border border-primary/40 bg-soft space-y-3"
            >
              <h3 className="text-sm font-bold">
                Create Case from Report ({districtLabel(convertingReport.district)})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Child name"
                  value={convChildName}
                  onChange={(e) => setConvChildName(e.target.value)}
                  className="touch-target px-3 py-2 rounded-[10px] border border-border bg-card text-xs"
                />
                <input
                  type="number"
                  required
                  min={3}
                  max={18}
                  value={convAge}
                  onChange={(e) => setConvAge(e.target.value)}
                  className="touch-target px-3 py-2 rounded-[10px] border border-border bg-card text-xs"
                />
                <input
                  type="text"
                  required
                  value={convPhone}
                  onChange={(e) => setConvPhone(e.target.value)}
                  className="touch-target px-3 py-2 rounded-[10px] border border-border bg-card text-xs"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="touch-target px-4 py-1.5 rounded-[10px] bg-primary text-white text-xs font-medium"
                >
                  Create Case
                </button>
                <button
                  type="button"
                  onClick={() => setConvertingReport(null)}
                  className="touch-target px-4 py-1.5 rounded-[10px] border border-border bg-card text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* 5. Transfers */}
      {!loading && tab === 'transfers' && (
        <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
          <h2 className="text-xl font-bold">Transfer Requests</h2>
          {transfers.length === 0 ? (
            <EmptyState message="No transfer requests yet." />
          ) : (
            <div className="space-y-3">
              {transfers.map((tr) => (
                <div
                  key={tr.id}
                  className="p-4 rounded-xl border border-border bg-bg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">
                      <Link
                        to={`/cases/${tr.case_code}`}
                        className="font-mono text-primary underline mr-2"
                      >
                        {tr.case_code || 'Case'}
                      </Link>
                      {districtLabel(tr.from_district)} → {districtLabel(tr.to_district)} ({tr.status})
                    </p>
                    <p className="text-xs text-muted">
                      Requested by: {tr.requested_by_name || 'User'} • {tr.reason}
                      {tr.expected_date ? ` • Expected: ${tr.expected_date}` : ''}
                    </p>
                  </div>
                  {tr.status === 'pending' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void runAdminAction(async () => {
                            await apiFetch(`/admin/transfers/${tr.id}/review`, {
                              method: 'POST',
                              body: JSON.stringify({ decision: 'approve' }),
                            });
                          }, `Transfer approved for ${tr.case_code}.`)
                        }
                        className="touch-target px-3.5 py-1.5 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover transition"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAdminAction(async () => {
                            await apiFetch(`/admin/transfers/${tr.id}/review`, {
                              method: 'POST',
                              body: JSON.stringify({ decision: 'reject' }),
                            });
                          }, `Transfer rejected for ${tr.case_code}.`)
                        }
                        className="touch-target px-3.5 py-1.5 rounded-[10px] border border-[#F5C2C2] text-[#8F2424] text-xs font-medium hover:bg-[#FDECEC] transition"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 6. Users */}
      {!loading && tab === 'users' && (
        <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
          <h2 className="text-xl font-bold">User Accounts</h2>
          <div className="space-y-2">
            {users.map((u) => (
              <div
                key={u.id}
                className="p-3.5 rounded-xl border border-border bg-bg flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-semibold">{u.full_name}</p>
                  <p className="text-muted">
                    {u.email} • {u.role} • <strong>{u.status}</strong>
                  </p>
                </div>
                <div className="flex gap-1.5">
                  {u.status !== 'verified' && (
                    <button
                      type="button"
                      onClick={() =>
                        void runAdminAction(async () => {
                          await apiFetch(`/admin/users/${u.id}/verify`, {
                            method: 'POST',
                            body: JSON.stringify({ status: 'verified' }),
                          });
                        }, `${u.full_name} verified.`)
                      }
                      className="px-3 py-1.5 rounded-[10px] bg-primary text-white font-medium"
                    >
                      Verify
                    </button>
                  )}
                  {u.status !== 'suspended' && u.role !== 'admin' && (
                    <button
                      type="button"
                      onClick={() =>
                        void runAdminAction(async () => {
                          await apiFetch(`/admin/users/${u.id}/verify`, {
                            method: 'POST',
                            body: JSON.stringify({ status: 'suspended' }),
                          });
                        }, `${u.full_name} suspended.`)
                      }
                      className="px-3 py-1.5 rounded-[10px] border border-[#F5C2C2] text-[#8F2424]"
                    >
                      Suspend
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 8. All cases */}
      {!loading && tab === 'cases' && (
        <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
          <h2 className="text-xl font-bold">All Cases ({allCases.length})</h2>
          {allCases.length === 0 ? (
            <EmptyState message="No cases found." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {allCases.map((c) => (
                <CaseCard key={c.id} item={c} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* 7. Audit log */}
      {!loading && tab === 'audit' && (
        <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
          <h2 className="text-xl font-bold">Identity View Audit Log</h2>
          {auditLogs.length === 0 ? (
            <EmptyState message="No identity views logged yet." />
          ) : (
            <div className="space-y-2">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-3.5 rounded-xl border border-border bg-bg text-xs">
                  <p className="font-semibold">
                    {log.viewer_name || 'User'} ({log.viewer_role}) viewed{' '}
                    <Link
                      to={`/cases/${log.case_code}`}
                      className="font-mono text-primary underline"
                    >
                      {log.case_code || 'Case'}
                    </Link>
                  </p>
                  <p className="text-muted mt-0.5">
                    Fields: {log.viewed_fields} • {new Date(log.viewed_at).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export function AdminPage() {
  const { user, loading } = useAuth();
  if (loading) return <div className="py-10"><LoadingState /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return (
    <div className="py-10">
      <AdminConsole />
    </div>
  );
}
