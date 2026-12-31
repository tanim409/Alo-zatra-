import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { CaseItem, ChildReport } from '../types';

export function ReportChildPage() {
  const { lang, lookups, districtLabel } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [district, setDistrict] = useState('dhaka');
  const [area, setArea] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [reports, setReports] = useState<ChildReport[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);

  // Convert modal state
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [childName, setChildName] = useState('');
  const [age, setAge] = useState('9');
  const [guardianPhone, setGuardianPhone] = useState('+8801000000000');

  const isVerifiedOrg =
    user &&
    (user.role === 'admin' ||
      ((user.role === 'supporter' || user.role === 'school') && user.status === 'verified'));

  const loadReports = async () => {
    if (!user) return;
    setLoadingReports(true);
    try {
      const data = await apiFetch<ChildReport[]>('/reports');
      setReports(data);
    } catch {
      // ignore
    } finally {
      setLoadingReports(false);
    }
  };

  useEffect(() => {
    void loadReports();
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch<ChildReport>('/reports', {
        method: 'POST',
        body: JSON.stringify({ district, area, description }),
      });
      setArea('');
      setDescription('');
      setSuccess('Report submitted safely. Verified organisations will follow up.');
      void loadReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertingId) return;
    try {
      const created = await apiFetch<CaseItem>(`/reports/${convertingId}/convert`, {
        method: 'POST',
        body: JSON.stringify({
          child_name: childName,
          age: Number(age),
          gender: 'boy',
          upazila: 'Reported Area',
          guardian_phone: guardianPhone,
          target_class: 'Class 2',
          primary_barrier: 'cost',
        }),
      });
      setConvertingId(null);
      navigate(`/cases/${created.case_code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed');
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
      <div className="p-5 rounded-xl border border-[var(--accent)] bg-[var(--surface)] flex items-start gap-3">
        <ShieldAlert className="w-6 h-6 text-[var(--accent)] shrink-0 mt-0.5" />
        <div className="text-sm">
          <h1 className="text-xl font-bold mb-1">Report an out-of-school child</h1>
          <p className="text-[var(--muted)]">
            Safety notice: Do not photograph or confront a child without guardian consent. Exact location is visible only to verified organisations and admins.
          </p>
        </div>
      </div>

      {!user ? (
        <div className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-center space-y-3">
          <p className="text-sm text-[var(--muted)]">
            Please sign in to submit a report (rate limited to prevent abuse).
          </p>
          <Link
            to="/login"
            className="touch-target inline-flex items-center px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-sm font-medium"
          >
            Login
          </Link>
        </div>
      ) : (
        <>
          {error && <ErrorState message={error} />}
          {success && (
            <div className="p-4 rounded-xl border border-[var(--primary)] bg-[#EEF1E4] text-[var(--primary)] text-sm">
              {success}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-4"
          >
            <div>
              <label htmlFor="rep-district" className="block text-sm font-medium mb-1">
                District *
              </label>
              <select
                id="rep-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              >
                {lookups?.districts.map((d) => (
                  <option key={d.code} value={d.code}>
                    {lang === 'bn' ? d.name_bn : d.name_en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rep-area" className="block text-sm font-medium mb-1">
                Exact area / landmark (visible only to verified orgs) *
              </label>
              <input
                id="rep-area"
                type="text"
                required
                minLength={2}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>

            <div>
              <label htmlFor="rep-desc" className="block text-sm font-medium mb-1">
                Description *
              </label>
              <textarea
                id="rep-desc"
                rows={3}
                required
                minLength={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="touch-target px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-sm font-medium disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </form>

          {/* Follow-up queue */}
          <div className="space-y-4">
            <h2 className="text-xl font-bold">
              {isVerifiedOrg ? 'Outreach Follow-up Queue' : 'Your Submitted Reports'}
            </h2>
            {loadingReports ? (
              <LoadingState />
            ) : reports.length === 0 ? (
              <EmptyState message="No reports yet." />
            ) : (
              <div className="space-y-3">
                {reports.map((r) => (
                  <div
                    key={r.id}
                    className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="text-sm space-y-1">
                      <p className="font-semibold">
                        {districtLabel(r.district)} {r.area ? `• ${r.area}` : ''}
                      </p>
                      <p className="text-[var(--muted)]">{r.description}</p>
                      <p className="text-xs text-[var(--muted)]">Status: {r.status}</p>
                    </div>
                    {isVerifiedOrg && r.status === 'open' && (
                      <button
                        type="button"
                        onClick={() => setConvertingId(r.id)}
                        className="touch-target px-4 py-2 rounded-xl border border-[var(--primary)] text-[var(--primary)] text-xs font-medium shrink-0"
                      >
                        Convert to Case
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {convertingId && (
            <form
              onSubmit={handleConvert}
              className="p-5 rounded-xl border border-[var(--accent)] bg-[var(--bg)] space-y-3"
            >
              <h3 className="font-bold">Convert Report to Child Case</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Child name"
                  value={childName}
                  onChange={(e) => setChildName(e.target.value)}
                  className="touch-target px-3 py-2 rounded-xl border border-[var(--border)] text-sm"
                />
                <input
                  type="number"
                  required
                  min={3}
                  max={18}
                  placeholder="Age"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="touch-target px-3 py-2 rounded-xl border border-[var(--border)] text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Guardian phone"
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  className="touch-target px-3 py-2 rounded-xl border border-[var(--border)] text-sm"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="touch-target px-4 py-2 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-xs font-medium"
                >
                  Create Case
                </button>
                <button
                  type="button"
                  onClick={() => setConvertingId(null)}
                  className="touch-target px-4 py-2 rounded-xl border border-[var(--border)] text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
