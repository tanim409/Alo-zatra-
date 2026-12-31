import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CaseCard } from '../components/CaseCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type {
  CaseItem,
  IdentityAuditLog,
  ResponsibilityRequest,
  User,
} from '../types';

export function DashboardPage() {
  const { user } = useAuth();
  const [myCases, setMyCases] = useState<CaseItem[]>([]);
  const [queue, setQueue] = useState<CaseItem[]>([]);
  const [unclaimed, setUnclaimed] = useState<CaseItem[]>([]);
  const [respRequests, setRespRequests] = useState<ResponsibilityRequest[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [auditLogs, setAuditLogs] = useState<IdentityAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verifyNote, setVerifyNote] = useState('Verified after document & community check');

  const loadDashboard = async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const mine = await apiFetch<CaseItem[]>('/cases/mine');
      setMyCases(mine);

      if (
        user.role === 'admin' ||
        ((user.role === 'school' || user.role === 'supporter') && user.status === 'verified')
      ) {
        const q = await apiFetch<CaseItem[]>('/cases/queue').catch(() => []);
        setQueue(q);
      }

      if (user.role === 'admin') {
        const [unc, rr, us, logs] = await Promise.all([
          apiFetch<CaseItem[]>('/admin/unclaimed-cases').catch(() => []),
          apiFetch<ResponsibilityRequest[]>('/admin/responsibility-requests?status=pending').catch(
            () => []
          ),
          apiFetch<User[]>('/admin/users').catch(() => []),
          apiFetch<IdentityAuditLog[]>('/admin/audit-logs').catch(() => []),
        ]);
        setUnclaimed(unc);
        setRespRequests(rr);
        setUsers(us);
        setAuditLogs(logs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, [user?.id]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 text-center space-y-4">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-[var(--muted)]">Please login to view your dashboard.</p>
        <Link
          to="/login"
          className="touch-target inline-flex items-center px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-sm font-medium"
        >
          Login
        </Link>
      </div>
    );
  }

  const handleVerifyCase = async (caseCode: string, decision: 'verify' | 'reject') => {
    try {
      await apiFetch(`/cases/${caseCode}/verify`, {
        method: 'POST',
        body: JSON.stringify({ decision, note: verifyNote }),
      });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    }
  };

  const handleReviewResp = async (reqId: string, decision: 'approve' | 'reject') => {
    try {
      await apiFetch(`/admin/responsibility-requests/${reqId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review failed');
    }
  };

  const handleVerifyUser = async (userId: string, status: 'verified' | 'suspended') => {
    try {
      await apiFetch(`/admin/users/${userId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'User update failed');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 space-y-8">
      <div className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{user.full_name}</h1>
          <p className="text-sm text-[var(--muted)] capitalize">
            Role: {user.role} • Status: {user.status}
            {user.is_demo ? ' • Synthetic Demo Account (Simulated Verification)' : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/apply"
            className="touch-target px-4 py-2 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-sm font-medium inline-flex items-center"
          >
            Apply for a child
          </Link>
          <Link
            to="/cases"
            className="touch-target px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-medium inline-flex items-center"
          >
            Browse Cases
          </Link>
        </div>
      </div>

      {loading && <LoadingState />}
      {error && <ErrorState message={error} onRetry={loadDashboard} />}

      {/* Admin: F14 Unclaimed 7-day cases */}
      {user.role === 'admin' && (
        <section className="p-6 rounded-xl border border-[var(--accent)] bg-[var(--surface)] space-y-3">
          <h2 className="text-lg font-bold">
            Unclaimed Verified Cases (7+ days) — {unclaimed.length}
          </h2>
          {unclaimed.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No unclaimed cases over 7 days.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {unclaimed.map((c) => (
                <CaseCard key={c.id} item={c} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Admin: Responsibility Requests */}
      {user.role === 'admin' && (
        <section className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3">
          <h2 className="text-lg font-bold">Pending Responsibility Requests</h2>
          {respRequests.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No pending requests.</p>
          ) : (
            <div className="space-y-2">
              {respRequests.map((rr) => (
                <div
                  key={rr.id}
                  className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <p className="font-mono text-xs text-[var(--muted)]">Case ID: {rr.case_id}</p>
                    <p>{rr.note || 'Supporter requested full responsibility'}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleReviewResp(rr.id, 'approve')}
                      className="touch-target px-3.5 py-1.5 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-xs font-medium"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReviewResp(rr.id, 'reject')}
                      className="touch-target px-3.5 py-1.5 rounded-xl border border-[#D7A69F] text-[#7D2E25] text-xs font-medium"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Verification Queue (Verified School / Verified Supporter / Admin) */}
      {(user.role === 'admin' ||
        ((user.role === 'school' || user.role === 'supporter') && user.status === 'verified')) && (
        <section className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Case Verification Queue</h2>
            <input
              type="text"
              value={verifyNote}
              onChange={(e) => setVerifyNote(e.target.value)}
              placeholder="Verification note"
              className="touch-target px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs w-full sm:w-72"
            />
          </div>
          {queue.length === 0 ? (
            <EmptyState message="No submitted cases waiting for verification." />
          ) : (
            <div className="space-y-3">
              {queue.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="text-sm">
                    <Link
                      to={`/cases/${c.case_code}`}
                      className="font-mono font-bold text-[var(--primary)] underline"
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
                      className="touch-target px-3.5 py-1.5 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-xs font-medium"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleVerifyCase(c.case_code, 'reject')}
                      className="touch-target px-3.5 py-1.5 rounded-xl border border-[#D7A69F] text-[#7D2E25] text-xs font-medium"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* My Cases */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold">
          {user.role === 'family'
            ? 'My Submitted Cases'
            : user.role === 'supporter'
            ? 'Cases I Am Responsible For'
            : user.role === 'school'
            ? 'Linked Students'
            : 'All Cases'}
        </h2>
        {myCases.length === 0 ? (
          <EmptyState message="No cases in your list yet." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {myCases.map((c) => (
              <CaseCard key={c.id} item={c} />
            ))}
          </div>
        )}
      </section>

      {/* Admin: User Verification & Identity Audit Logs */}
      {user.role === 'admin' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3">
            <h2 className="text-lg font-bold">User Accounts</h2>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="p-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold">{u.full_name}</p>
                    <p className="text-[var(--muted)]">
                      {u.email} • {u.role} • <strong>{u.status}</strong>
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    {u.status !== 'verified' && (
                      <button
                        type="button"
                        onClick={() => void handleVerifyUser(u.id, 'verified')}
                        className="px-2.5 py-1 rounded-lg bg-[var(--primary)] text-[#FAF8F3]"
                      >
                        Verify
                      </button>
                    )}
                    {u.status !== 'suspended' && u.role !== 'admin' && (
                      <button
                        type="button"
                        onClick={() => void handleVerifyUser(u.id, 'suspended')}
                        className="px-2.5 py-1 rounded-lg border border-[#D7A69F] text-[#7D2E25]"
                      >
                        Suspend
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3">
            <h2 className="text-lg font-bold">Identity View Audit Log</h2>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[var(--muted)]">No identity views logged yet.</p>
              ) : (
                auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs"
                  >
                    <p className="font-semibold">
                      Role: {log.viewer_role} • Viewed: {log.viewed_fields}
                    </p>
                    <p className="text-[var(--muted)]">
                      Case: {log.case_id} • {new Date(log.viewed_at).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
