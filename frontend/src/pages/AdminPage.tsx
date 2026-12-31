import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { CaseCard } from '../components/CaseCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type {
  CaseItem,
  CaseQuestion,
  CaseTransfer,
  ChildReport,
  IdentityAuditLog,
  ResponsibilityRequest,
  User,
} from '../types';

export function AdminConsole() {
  const { lang } = useApp();
  const { user } = useAuth();

  const [queue, setQueue] = useState<CaseItem[]>([]);
  const [unclaimed, setUnclaimed] = useState<CaseItem[]>([]);
  const [respRequests, setRespRequests] = useState<ResponsibilityRequest[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [auditLogs, setAuditLogs] = useState<IdentityAuditLog[]>([]);
  const [reports, setReports] = useState<ChildReport[]>([]);
  const [questions, setQuestions] = useState<CaseQuestion[]>([]);
  const [transfers, setTransfers] = useState<CaseTransfer[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [respReasons, setRespReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verifyNote, setVerifyNote] = useState('Verified after document & community check');

  const loadAdminData = async (silent = false) => {
    if (!user || user.role !== 'admin') return;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [q, unc, rr, us, logs, reps, qs, trs] = await Promise.all([
        apiFetch<CaseItem[]>('/cases/queue'),
        apiFetch<CaseItem[]>('/admin/unclaimed-cases'),
        apiFetch<ResponsibilityRequest[]>('/admin/responsibility-requests?status=pending'),
        apiFetch<User[]>('/admin/users'),
        apiFetch<IdentityAuditLog[]>('/admin/audit-logs'),
        apiFetch<ChildReport[]>('/reports'),
        apiFetch<CaseQuestion[]>('/admin/questions'),
        apiFetch<CaseTransfer[]>('/admin/transfers'),
      ]);
      setQueue(q);
      setUnclaimed(unc);
      setRespRequests(rr);
      setUsers(us);
      setAuditLogs(logs);
      setReports(reps);
      setQuestions(qs);
      setTransfers(trs);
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
    const timer = window.setInterval(() => void loadAdminData(true), 15000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
    };
  }, [user?.id]);

  if (!user || user.role !== 'admin') return <Navigate to="/dashboard" replace />;

  const handleVerifyCase = async (caseCode: string, decision: 'verify' | 'reject') => {
    try {
      await apiFetch(`/cases/${caseCode}/verify`, {
        method: 'POST',
        body: JSON.stringify({ decision, note: verifyNote }),
      });
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    }
  };

  const handleReviewResp = async (reqId: string, decision: 'approve' | 'reject') => {
    try {
      await apiFetch(`/admin/responsibility-requests/${reqId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          note: respReasons[reqId] || undefined,
        }),
      });
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review failed');
    }
  };

  const handleReviewTransfer = async (transferId: string, decision: 'approve' | 'reject') => {
    try {
      await apiFetch(`/admin/transfers/${transferId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer review failed');
    }
  };

  const handleReplyQuestion = async (qId: string) => {
    const reply = (replyDrafts[qId] || '').trim();
    if (reply.length < 2) return;
    try {
      await apiFetch(`/admin/questions/${qId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ reply }),
      });
      setReplyDrafts((prev) => ({ ...prev, [qId]: '' }));
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reply failed');
    }
  };

  const handleVerifyUser = async (userId: string, status: 'verified' | 'suspended') => {
    try {
      await apiFetch(`/admin/users/${userId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'User update failed');
    }
  };

  return (
    <div className="space-y-8">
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
              : 'Verify accounts and cases, approve responsibility requests, and monitor alerts.'}
          </p>
        </div>
        <Link
          to="/cases"
          className="touch-target px-4 py-2.5 rounded-[10px] border border-primary text-primary text-sm font-medium hover:bg-soft transition inline-flex items-center"
        >
          {lang === 'bn' ? 'সকল কেস দেখুন' : 'Browse All Cases'}
        </Link>
      </div>

      {loading && <LoadingState />}
      {error && <ErrorState message={error} onRetry={loadAdminData} />}

      {/* Unclaimed 7-day cases */}
      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
        <h2 className="text-xl font-bold">
          {lang === 'bn'
            ? `৭+ দিন ধরে দায়িত্বহীন কেস (${unclaimed.length})`
            : `Unclaimed Verified Cases (7+ days) — ${unclaimed.length}`}
        </h2>
        {unclaimed.length === 0 ? (
          <p className="text-sm text-muted">
            {lang === 'bn' ? 'কোনো unclaimed কেস নেই।' : 'No unclaimed cases over 7 days.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {unclaimed.map((c) => (
              <CaseCard key={c.id} item={c} />
            ))}
          </div>
        )}
      </section>

      {/* Pending Responsibility Requests */}
      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
        <h2 className="text-xl font-bold">
          {lang === 'bn' ? 'দায়িত্ব গ্রহণের আবেদন' : 'Pending Responsibility Requests'}
        </h2>
        {respRequests.length === 0 ? (
          <p className="text-sm text-muted">
            {lang === 'bn' ? 'কোনো অপেক্ষমাণ আবেদন নেই।' : 'No pending requests.'}
          </p>
        ) : (
          <div className="space-y-3">
            {respRequests.map((rr) => (
              <div
                key={rr.id}
                className="p-4 rounded-xl border border-border bg-bg space-y-3 text-sm"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                  <p>
                    <strong>Applicant:</strong> {rr.full_name || 'N/A'} ({rr.phone || 'No phone'})
                  </p>
                  <p>
                    <strong>Occupation / Org:</strong> {rr.occupation_or_org || 'N/A'}
                  </p>
                  <p>
                    <strong>Support:</strong> {rr.support_type} • {rr.duration_months} months
                  </p>
                  <p>
                    <strong>Cost:</strong>{' '}
                    {rr.monthly_cost ? `৳${Number(rr.monthly_cost).toLocaleString()}/mo` : '—'} • Total:{' '}
                    {rr.total_cost ? `৳${Number(rr.total_cost).toLocaleString()}` : '—'}
                  </p>
                  <p>
                    <strong>Privacy consent:</strong> {rr.privacy_consent ? 'Yes' : 'No'}
                  </p>
                  <p className="font-mono text-muted">Case ID: {rr.case_id}</p>
                </div>
                {rr.note && (
                  <p className="text-xs text-muted">
                    <strong>Note:</strong> {rr.note}
                  </p>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="Decision reason / note (required if rejecting)"
                    value={respReasons[rr.id] ?? ''}
                    onChange={(e) =>
                      setRespReasons((prev) => ({ ...prev, [rr.id]: e.target.value }))
                    }
                    className="touch-target flex-1 px-3 py-1.5 rounded-[10px] border border-border bg-card text-xs"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleReviewResp(rr.id, 'approve')}
                      className="touch-target px-4 py-2 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover transition"
                    >
                      {lang === 'bn' ? 'অনুমোদন' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReviewResp(rr.id, 'reject')}
                      className="touch-target px-4 py-2 rounded-[10px] border border-[#F5C2C2] text-[#8F2424] text-xs font-medium hover:bg-[#FDECEC] transition"
                    >
                      {lang === 'bn' ? 'বাতিল' : 'Reject'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Case Verification Queue */}
      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-xl font-bold">
            {lang === 'bn' ? 'কেস যাচাই তালিকা' : 'Case Verification Queue'}
          </h2>
          <input
            type="text"
            value={verifyNote}
            onChange={(e) => setVerifyNote(e.target.value)}
            placeholder="Verification note"
            className="touch-target px-3 py-1.5 rounded-[10px] border border-border bg-bg text-xs w-full sm:w-72"
          />
        </div>
        {queue.length === 0 ? (
          <EmptyState
            message={
              lang === 'bn' ? 'যাচাইয়ের জন্য কোনো নতুন কেস নেই।' : 'No submitted cases waiting.'
            }
          />
        ) : (
          <div className="space-y-3">
            {queue.map((c) => (
              <div
                key={c.id}
                className="p-4 rounded-xl border border-border bg-bg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="text-sm">
                  <Link
                    to={`/cases/${c.case_code}`}
                    className="font-mono font-bold text-primary underline"
                  >
                    {c.case_code}
                  </Link>{' '}
                  • Age {c.age} • {c.target_class} • {c.district}
                  {c.upazila ? ` (${c.upazila})` : ''}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleVerifyCase(c.case_code, 'verify')}
                    className="touch-target px-4 py-2 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover transition"
                  >
                    {lang === 'bn' ? 'যাচাই করুন' : 'Verify'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleVerifyCase(c.case_code, 'reject')}
                    className="touch-target px-4 py-2 rounded-[10px] border border-[#F5C2C2] text-[#8F2424] text-xs font-medium hover:bg-[#FDECEC] transition"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Reject'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Supporter Questions */}
      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
        <h2 className="text-xl font-bold">
          {lang === 'bn' ? 'সহায়তাকারীদের প্রশ্ন' : 'Supporter Questions'}
        </h2>
        {questions.length === 0 ? (
          <p className="text-sm text-muted">No questions asked yet.</p>
        ) : (
          <div className="space-y-3">
            {questions.map((q) => (
              <div key={q.id} className="p-4 rounded-xl border border-border bg-bg space-y-2 text-sm">
                <p className="font-medium">Q: {q.message}</p>
                <p className="text-xs text-muted font-mono">Case ID: {q.case_id}</p>
                {q.admin_reply ? (
                  <p className="text-xs text-primary font-medium">Replied: {q.admin_reply}</p>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Write a reply to the supporter..."
                      value={replyDrafts[q.id] ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      className="touch-target flex-1 px-3 py-1.5 rounded-[10px] border border-border bg-card text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleReplyQuestion(q.id)}
                      className="touch-target px-4 py-1.5 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover transition"
                    >
                      Send Reply
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Transfers Queue */}
      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
        <h2 className="text-xl font-bold">
          {lang === 'bn' ? 'এলাকা পরিবর্তনের আবেদন' : `Transfer Requests (${transfers.filter((t) => t.status === 'pending').length} pending)`}
        </h2>
        {transfers.length === 0 ? (
          <p className="text-sm text-muted">No transfer requests yet.</p>
        ) : (
          <div className="space-y-2">
            {transfers.map((tr) => (
              <div
                key={tr.id}
                className="p-4 rounded-xl border border-border bg-bg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
              >
                <div>
                  <p className="font-semibold">
                    {tr.from_district} → {tr.to_district} ({tr.status})
                  </p>
                  <p className="text-xs text-muted">
                    {tr.reason}
                    {tr.expected_date ? ` • Expected: ${tr.expected_date}` : ''}
                  </p>
                </div>
                {tr.status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleReviewTransfer(tr.id, 'approve')}
                      className="touch-target px-3.5 py-1.5 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover transition"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReviewTransfer(tr.id, 'reject')}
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

      {/* Child Reports */}
      <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
        <h2 className="text-xl font-bold">
          {lang === 'bn' ? 'রিপোর্টকৃত শিশু' : 'Reported Children Queue'}
        </h2>
        {reports.length === 0 ? (
          <p className="text-sm text-muted">No reports yet.</p>
        ) : (
          <div className="space-y-2">
            {reports.map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-xl border border-border bg-bg text-sm"
              >
                <p className="font-semibold">
                  {r.district} {r.area ? `• ${r.area}` : ''} ({r.status})
                </p>
                <p className="text-xs text-muted mt-1">{r.description}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Users & Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
          <h2 className="text-xl font-bold">
            {lang === 'bn' ? 'ব্যবহারকারী অ্যাকাউন্ট' : 'User Accounts'}
          </h2>
          <div className="space-y-2 max-h-80 overflow-y-auto">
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
                      onClick={() => void handleVerifyUser(u.id, 'verified')}
                      className="px-3 py-1.5 rounded-[10px] bg-primary text-white font-medium"
                    >
                      Verify
                    </button>
                  )}
                  {u.status !== 'suspended' && u.role !== 'admin' && (
                    <button
                      type="button"
                      onClick={() => void handleVerifyUser(u.id, 'suspended')}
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

        <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
          <h2 className="text-xl font-bold">
            {lang === 'bn' ? 'পরিচয় দেখার অডিট লগ' : 'Identity View Audit Log'}
          </h2>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {auditLogs.length === 0 ? (
              <p className="text-xs text-muted">No identity views logged yet.</p>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3.5 rounded-xl border border-border bg-bg text-xs"
                >
                  <p className="font-semibold">
                    Role: {log.viewer_role} • Viewed: {log.viewed_fields}
                  </p>
                  <p className="text-muted mt-0.5">
                    Case: {log.case_id} • {new Date(log.viewed_at).toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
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
