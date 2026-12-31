import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Lock, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { CaseCard } from '../components/CaseCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { CaseItem, ChildReport, NotificationItem } from '../types';

type TabKey = 'cases' | 'apply' | 'work' | 'notifications';

interface NeedDraft {
  need_type: string;
  description: string;
  amount_required: string;
}

export function DashboardPage() {
  const { t, lang, lookups, districtLabel, barrierLabel, needLabel } = useApp();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as TabKey) || 'cases';
  const [tab, setTab] = useState<TabKey>(
    ['cases', 'apply', 'work', 'notifications'].includes(initialTab) ? initialTab : 'cases'
  );
  const [applyMode, setApplyMode] = useState<'apply' | 'report'>(
    searchParams.get('mode') === 'report' ? 'report' : 'apply'
  );

  // Cases tab
  const [allCases, setAllCases] = useState<CaseItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // My Work tab
  const [myCases, setMyCases] = useState<CaseItem[]>([]);
  const [queue, setQueue] = useState<CaseItem[]>([]);
  const [verifyNote, setVerifyNote] = useState('Verified after community check');

  // Notifications tab
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Apply form state (3-step)
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [childName, setChildName] = useState('');
  const [age, setAge] = useState('9');
  const [gender, setGender] = useState<'boy' | 'girl' | 'other'>('boy');
  const [district, setDistrict] = useState('dhaka');
  const [upazila, setUpazila] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [hasBirthCert, setHasBirthCert] = useState(false);
  const [birthRegNumber, setBirthRegNumber] = useState('');
  const [targetClass, setTargetClass] = useState('Class 3');
  const [primaryBarrier, setPrimaryBarrier] = useState('cost');
  const [story, setStory] = useState('');
  const [needs, setNeeds] = useState<NeedDraft[]>([
    { need_type: 'books', description: 'Textbooks & notebooks', amount_required: '1500' },
  ]);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [formOk, setFormOk] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Report form state
  const [repDistrict, setRepDistrict] = useState('dhaka');
  const [repArea, setRepArea] = useState('');
  const [repDesc, setRepDesc] = useState('');

  const selectTab = (next: TabKey) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  const loadData = async () => {
    if (!user || user.role === 'admin') return;
    setLoading(true);
    setError(null);
    try {
      const [pub, mine, notifs] = await Promise.all([
        apiFetch<CaseItem[]>('/cases'),
        apiFetch<CaseItem[]>('/cases/mine'),
        apiFetch<NotificationItem[]>('/notifications'),
      ]);
      setAllCases(pub);
      setMyCases(mine);
      setNotifications(notifs);

      if ((user.role === 'school' || user.role === 'supporter') && user.status === 'verified') {
        const q = await apiFetch<CaseItem[]>('/cases/queue').catch(() => []);
        setQueue(q);
      } else {
        setQueue([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [user?.id]);

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCases.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.case_code.toLowerCase().includes(q) ||
        c.district.toLowerCase().includes(q) ||
        c.target_class.toLowerCase().includes(q) ||
        c.primary_barrier.toLowerCase().includes(q)
      );
    });
  }, [allCases, searchQuery, statusFilter]);

  if (authLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-10">
        <LoadingState />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;

  const roleLabels = {
    family: lang === 'bn' ? 'পরিবার / সাহায্যকারী' : 'Family / Helper',
    supporter: lang === 'bn' ? 'সহায়তাকারী' : 'Supporter',
    school: lang === 'bn' ? 'স্কুল' : 'School',
    admin: 'Admin',
  };

  const nextStepHint = (() => {
    if (user.role === 'family') {
      return lang === 'bn'
        ? 'পরবর্তী ধাপ: শিশুর জন্য আবেদন জমা দিন বা আপনার চলমান কেসের অবস্থা দেখুন।'
        : 'Next: Apply for a child or check the progress of your submitted cases in My Work.';
    }
    if (user.role === 'supporter') {
      if (user.status !== 'verified') {
        return lang === 'bn'
          ? 'অ্যাডমিন যাচাই বাকি আছে — আপনি এখন আইটেম প্রতিশ্রুতি দিতে পারেন, তবে দায়িত্ব নিতে যাচাই প্রয়োজন।'
          : 'Account pending verification — you can pledge items, while taking responsibility requires verification.';
      }
      return lang === 'bn'
        ? 'পরবর্তী ধাপ: যাচাইকৃত কেস দেখুন, উপকরণ বা খাদ্য সহায়তা দিন অথবা দায়িত্ব গ্রহণ করুন।'
        : 'Next: Browse verified cases to pledge support, request responsibility, or verify cases in My Work.';
    }
    if (user.status !== 'verified') {
      return lang === 'bn'
        ? 'অ্যাডমিন যাচাই বাকি আছে — যাচাই হলে আপনি কেস যাচাই ও উপস্থিতি যোগ করতে পারবেন।'
        : 'School pending verification — once verified, you can verify cases and record attendance.';
    }
    return lang === 'bn'
      ? 'পরবর্তী ধাপ: আপনার কাজে থাকা কেসগুলো যাচাই করুন এবং ভর্তি ও মাসিক উপস্থিতি আপডেট করুন।'
      : 'Next: Review pending cases and update student admission and monthly attendance in My Work.';
  })();

  const handleVerifyCase = async (caseCode: string, decision: 'verify' | 'reject') => {
    try {
      await apiFetch(`/cases/${caseCode}/verify`, {
        method: 'POST',
        body: JSON.stringify({ decision, note: verifyNote }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    }
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    setFormOk(null);
    setSubmitting(true);
    try {
      const created = await apiFetch<CaseItem>('/cases', {
        method: 'POST',
        body: JSON.stringify({
          child_name: childName,
          age: Number(age),
          gender,
          district,
          upazila,
          guardian_phone: guardianPhone,
          target_class: targetClass,
          story: story || null,
          primary_barrier: primaryBarrier,
          barriers: [primaryBarrier],
          has_birth_certificate: hasBirthCert,
          birth_reg_number: hasBirthCert ? birthRegNumber : null,
          needs: needs.map((n) => ({
            need_type: n.need_type,
            description: n.description || null,
            amount_required: Number(n.amount_required),
          })),
        }),
      });
      navigate(`/cases/${created.case_code}`);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    setFormOk(null);
    setSubmitting(true);
    try {
      await apiFetch<ChildReport>('/reports', {
        method: 'POST',
        body: JSON.stringify({ district: repDistrict, area: repArea, description: repDesc }),
      });
      setRepArea('');
      setRepDesc('');
      setFormOk(
        lang === 'bn'
          ? 'রিপোর্ট নিরাপদে জমা হয়েছে। যাচাইকৃত সংস্থা দ্রুত পদক্ষেপ নেবে।'
          : 'Report submitted safely. Verified organisations will follow up.'
      );
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Report failed');
    } finally {
      setSubmitting(false);
    }
  };

  const markNotifRead = async (id: string) => {
    try {
      const updated = await apiFetch<NotificationItem>(`/notifications/${id}/read`, {
        method: 'POST',
      });
      setNotifications((prev) => prev.map((n) => (n.id === id ? updated : n)));
    } catch {
      // ignore
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* 1. Top: Greeting, Role Badge, One-line Next Step */}
      <section className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold">
            {lang === 'bn' ? `স্বাগতম, ${user.full_name}` : `Welcome, ${user.full_name}`}
          </h1>
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[var(--primary)] text-[#FAF8F3]">
            {roleLabels[user.role]}
          </span>
          <span className="px-2.5 py-1 rounded-full text-xs border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]">
            {user.status}
          </span>
        </div>
        <p className="text-sm text-[var(--muted)]">{nextStepHint}</p>
      </section>

      {/* 2. Four Tabs Only */}
      <div
        role="tablist"
        aria-label="Dashboard sections"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2"
      >
        {(
          [
            { key: 'cases', label: lang === 'bn' ? 'সকল কেস' : 'Cases' },
            { key: 'apply', label: lang === 'bn' ? 'আবেদন / রিপোর্ট' : 'Apply / Report' },
            { key: 'work', label: lang === 'bn' ? 'আমার কাজ' : 'My Work' },
            {
              key: 'notifications',
              label:
                lang === 'bn'
                  ? `নোটিফিকেশন${unreadCount ? ` (${unreadCount})` : ''}`
                  : `Notifications${unreadCount ? ` (${unreadCount})` : ''}`,
            },
          ] as { key: TabKey; label: string }[]
        ).map((item) => (
          <button
            key={item.key}
            role="tab"
            type="button"
            aria-selected={tab === item.key}
            onClick={() => selectTab(item.key)}
            className={`touch-target px-4 py-2.5 rounded-xl border text-sm font-medium transition ${
              tab === item.key
                ? 'bg-[var(--primary)] text-[#FAF8F3] border-[var(--primary)]'
                : 'bg-[var(--surface)] text-[var(--text)] border-[var(--border)] hover:border-[var(--accent)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && <ErrorState message={error} onRetry={loadData} />}

      {/* Tab 1: Cases */}
      {tab === 'cases' && (
        <section className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'bn' ? 'কেস কোড, জেলা বা বাধা খুঁজুন...' : 'Search by code, district, barrier...'
              }
              className="touch-target px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="touch-target px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            >
              <option value="">{lang === 'bn' ? 'সব অবস্থা' : 'All statuses'}</option>
              <option value="verified">{t.statusVerified}</option>
              <option value="accepted">{t.statusAccepted}</option>
              <option value="admitted">{t.statusAdmitted}</option>
              <option value="fees_paid">{t.statusFeesPaid}</option>
              <option value="completed">{t.statusCompleted}</option>
            </select>
          </div>

          {loading ? (
            <LoadingState />
          ) : filteredCases.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {filteredCases.map((c) => (
                <CaseCard key={c.id} item={c} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Apply / Report */}
      {tab === 'apply' && (
        <section className="space-y-5">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setApplyMode('apply');
                setFormErr(null);
                setFormOk(null);
              }}
              className={`touch-target px-4 py-2 rounded-xl border text-sm font-medium ${
                applyMode === 'apply'
                  ? 'bg-[var(--primary)] text-[#FAF8F3] border-[var(--primary)]'
                  : 'bg-[var(--surface)] border-[var(--border)]'
              }`}
            >
              {lang === 'bn' ? 'শিশুর জন্য আবেদন' : 'Apply for a child'}
            </button>
            <button
              type="button"
              onClick={() => {
                setApplyMode('report');
                setFormErr(null);
                setFormOk(null);
              }}
              className={`touch-target px-4 py-2 rounded-xl border text-sm font-medium ${
                applyMode === 'report'
                  ? 'bg-[var(--primary)] text-[#FAF8F3] border-[var(--primary)]'
                  : 'bg-[var(--surface)] border-[var(--border)]'
              }`}
            >
              {lang === 'bn' ? 'শিশু রিপোর্ট করুন' : 'Report a child'}
            </button>
          </div>

          {formErr && <ErrorState message={formErr} />}
          {formOk && (
            <div className="p-4 rounded-xl border border-[var(--primary)] bg-[#EEF1E4] text-[var(--primary)] text-sm">
              {formOk}
            </div>
          )}

          {applyMode === 'apply' ? (
            <form
              onSubmit={handleApplySubmit}
              className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-5 max-w-2xl"
            >
              <div className="flex gap-2 text-xs font-medium">
                {[1, 2, 3].map((n) => (
                  <span
                    key={n}
                    className={`flex-1 text-center py-2 rounded-xl border ${
                      step === n
                        ? 'bg-[var(--primary)] text-[#FAF8F3] border-[var(--primary)]'
                        : 'bg-[var(--bg)] text-[var(--muted)] border-[var(--border)]'
                    }`}
                  >
                    {n === 1
                      ? lang === 'bn'
                        ? '১. শিশু'
                        : '1. Child'
                      : n === 2
                      ? lang === 'bn'
                        ? '২. অবস্থা'
                        : '2. Situation'
                      : lang === 'bn'
                      ? '৩. প্রয়োজন'
                      : '3. Needs'}
                  </span>
                ))}
              </div>

              {step === 1 && (
                <div className="space-y-3">
                  <input
                    type="text"
                    required
                    placeholder={lang === 'bn' ? 'শিশুর নাম *' : 'Child full name *'}
                    value={childName}
                    onChange={(e) => setChildName(e.target.value)}
                    className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      min={3}
                      max={18}
                      required
                      placeholder="Age"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="touch-target px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                    />
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as 'boy' | 'girl' | 'other')}
                      className="touch-target px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                    >
                      <option value="boy">Boy / ছেলে</option>
                      <option value="girl">Girl / মেয়ে</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="touch-target px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                    >
                      {lookups?.districts.map((d) => (
                        <option key={d.code} value={d.code}>
                          {lang === 'bn' ? d.name_bn : d.name_en}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      placeholder={lang === 'bn' ? 'এলাকা / উপজেলা *' : 'Upazila / Area *'}
                      value={upazila}
                      onChange={(e) => setUpazila(e.target.value)}
                      className="touch-target px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    placeholder={lang === 'bn' ? 'অভিভাবকের ফোন *' : 'Guardian phone *'}
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                    className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                  />
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={hasBirthCert}
                      onChange={(e) => setHasBirthCert(e.target.checked)}
                      className="w-4 h-4 accent-[var(--primary)]"
                    />
                    <span>
                      {lang === 'bn' ? 'জন্ম নিবন্ধন সনদ আছে' : 'Has birth registration certificate'}
                    </span>
                  </label>
                  {hasBirthCert && (
                    <input
                      type="text"
                      required
                      placeholder={lang === 'bn' ? 'জন্ম নিবন্ধন নম্বর' : 'Birth registration number'}
                      value={birthRegNumber}
                      onChange={(e) => setBirthRegNumber(e.target.value)}
                      className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                    />
                  )}
                </div>
              )}

              {step === 2 && (
                <div className="space-y-3">
                  <input
                    type="text"
                    required
                    placeholder={lang === 'bn' ? 'শ্রেণি (যেমন Class 3)' : 'Target Class (e.g. Class 3)'}
                    value={targetClass}
                    onChange={(e) => setTargetClass(e.target.value)}
                    className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                  />
                  <select
                    value={primaryBarrier}
                    onChange={(e) => setPrimaryBarrier(e.target.value)}
                    className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                  >
                    {lookups?.barriers.map((b) => (
                      <option key={b.code} value={b.code}>
                        {lang === 'bn' ? b.label_bn : b.label_en}
                      </option>
                    ))}
                  </select>
                  <textarea
                    rows={3}
                    placeholder={lang === 'bn' ? 'সংক্ষিপ্ত বিবরণ' : 'Short background story'}
                    value={story}
                    onChange={(e) => setStory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                  />
                </div>
              )}

              {step === 3 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">
                      {lang === 'bn' ? 'প্রয়োজনীয় উপকরণ' : 'Required Items'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setNeeds((prev) => [
                          ...prev,
                          { need_type: 'uniform', description: '', amount_required: '1000' },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] underline"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                  {needs.map((n, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={n.need_type}
                        onChange={(e) => {
                          const v = e.target.value;
                          setNeeds((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, need_type: v } : x))
                          );
                        }}
                        className="touch-target px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                      >
                        {lookups?.need_types.map((nt) => (
                          <option key={nt.code} value={nt.code}>
                            {lang === 'bn' ? nt.label_bn : nt.label_en}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        required
                        value={n.amount_required}
                        onChange={(e) => {
                          const v = e.target.value;
                          setNeeds((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, amount_required: v } : x))
                          );
                        }}
                        className="touch-target px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                      />
                      <div className="flex gap-1">
                        <input
                          type="text"
                          placeholder="Note"
                          value={n.description}
                          onChange={(e) => {
                            const v = e.target.value;
                            setNeeds((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, description: v } : x))
                            );
                          }}
                          className="touch-target flex-1 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                        />
                        {needs.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setNeeds((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-2 text-[#7D2E25]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  <p className="text-xs text-[var(--muted)]">
                    {districtLabel(district)} • {barrierLabel(primaryBarrier)} •{' '}
                    {needs.map((n) => `${needLabel(n.need_type)} ৳${n.amount_required}`).join(', ')}
                  </p>
                </div>
              )}

              <div className="flex justify-between pt-2">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}
                    className="touch-target px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                  >
                    {lang === 'bn' ? 'পেছনে' : 'Back'}
                  </button>
                ) : (
                  <span />
                )}

                {step < 3 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}
                    className="touch-target px-5 py-2 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-sm font-medium"
                  >
                    {lang === 'bn' ? 'পরবর্তী' : 'Next'}
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="touch-target inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-sm font-medium disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'আবেদন জমা দিন' : 'Submit Application'}</span>
                  </button>
                )}
              </div>
            </form>
          ) : (
            <form
              onSubmit={handleReportSubmit}
              className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-4 max-w-2xl"
            >
              <div className="flex items-start gap-2.5 text-xs text-[var(--muted)]">
                <ShieldAlert className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                <span>
                  {lang === 'bn'
                    ? 'সতর্কতা: অভিভাবকের অনুমতি ছাড়া ছবি তুলবেন না। সঠিক অবস্থান শুধু যাচাইকৃত সংস্থা দেখতে পাবে।'
                    : 'Safety notice: Do not photograph a child without consent. Exact area is visible only to verified organisations.'}
                </span>
              </div>
              <select
                value={repDistrict}
                onChange={(e) => setRepDistrict(e.target.value)}
                className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              >
                {lookups?.districts.map((d) => (
                  <option key={d.code} value={d.code}>
                    {lang === 'bn' ? d.name_bn : d.name_en}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                minLength={2}
                placeholder={lang === 'bn' ? 'সঠিক এলাকা / ল্যান্ডমার্ক *' : 'Exact area / landmark *'}
                value={repArea}
                onChange={(e) => setRepArea(e.target.value)}
                className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
              <textarea
                rows={3}
                required
                minLength={5}
                placeholder={lang === 'bn' ? 'পরিস্থিতির বিবরণ *' : 'Situation description *'}
                value={repDesc}
                onChange={(e) => setRepDesc(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
              <button
                type="submit"
                disabled={submitting}
                className="touch-target px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-sm font-medium disabled:opacity-60"
              >
                {lang === 'bn' ? 'রিপোর্ট জমা দিন' : 'Submit Report'}
              </button>
            </form>
          )}
        </section>
      )}

      {/* Tab 3: My Work */}
      {tab === 'work' && (
        <section className="space-y-6">
          {/* Role-specific cases */}
          <div className="space-y-3">
            <h2 className="text-lg font-bold">
              {user.role === 'family'
                ? lang === 'bn'
                  ? 'আমার জমাকৃত আবেদন'
                  : 'My Applications'
                : user.role === 'supporter'
                ? lang === 'bn'
                  ? 'আমার দায়িত্বপ্রাপ্ত কেস'
                  : 'My Responsible Cases'
                : lang === 'bn'
                ? 'সংযুক্ত শিক্ষার্থী (ভর্তি ও উপস্থিতি)'
                : 'Linked Students (Admission & Attendance)'}
            </h2>
            {loading ? (
              <LoadingState />
            ) : myCases.length === 0 ? (
              <EmptyState
                message={
                  lang === 'bn' ? 'আপনার তালিকায় এখনো কোনো কেস নেই।' : 'No cases in your work list yet.'
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {myCases.map((c) => (
                  <CaseCard key={c.id} item={c} />
                ))}
              </div>
            )}
          </div>

          {/* Verification queue for Supporter & School */}
          {(user.role === 'supporter' || user.role === 'school') && (
            <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-3">
              <h2 className="text-lg font-bold">
                {lang === 'bn' ? 'যাচাইয়ের অপেক্ষায় থাকা কেস' : 'Verification Queue'}
              </h2>
              {user.status !== 'verified' ? (
                <p className="flex items-center gap-2 text-sm text-[var(--muted)]">
                  <Lock className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'লক করা: কেস যাচাই করতে আপনার অ্যাকাউন্টটি অ্যাডমিন দ্বারা যাচাইকৃত হতে হবে।'
                      : 'Locked: Your account must be verified by an admin before you can verify cases.'}
                  </span>
                </p>
              ) : queue.length === 0 ? (
                <p className="text-sm text-[var(--muted)]">
                  {lang === 'bn' ? 'যাচাইয়ের জন্য কোনো কেস নেই।' : 'No cases waiting for verification.'}
                </p>
              ) : (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={verifyNote}
                    onChange={(e) => setVerifyNote(e.target.value)}
                    placeholder="Verification note"
                    className="touch-target w-full sm:w-80 px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs"
                  />
                  {queue.map((c) => (
                    <div
                      key={c.id}
                      className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="text-sm">
                        <strong className="font-mono text-[var(--primary)]">{c.case_code}</strong> •{' '}
                        {t.ageLabel}: {c.age} • {c.target_class} • {districtLabel(c.district)}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleVerifyCase(c.case_code, 'verify')}
                          className="touch-target px-4 py-1.5 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-xs font-medium"
                        >
                          {lang === 'bn' ? 'যাচাই করুন' : 'Verify'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleVerifyCase(c.case_code, 'reject')}
                          className="touch-target px-4 py-1.5 rounded-xl border border-[#D7A69F] text-[#7D2E25] text-xs font-medium"
                        >
                          {lang === 'bn' ? 'বাতিল' : 'Reject'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Tab 4: Notifications */}
      {tab === 'notifications' && (
        <section className="space-y-3">
          {loading ? (
            <LoadingState />
          ) : notifications.length === 0 ? (
            <EmptyState
              message={lang === 'bn' ? 'কোনো নোটিফিকেশন নেই।' : 'No notifications yet.'}
            />
          ) : (
            <ul className="space-y-2">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm ${
                    n.is_read
                      ? 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                      : 'border-[var(--accent)] bg-[var(--surface)] text-[var(--text)]'
                  }`}
                >
                  <div>
                    <p className="font-semibold">{n.title}</p>
                    <p className="text-xs mt-0.5">{n.message}</p>
                  </div>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => void markNotifRead(n.id)}
                      className="touch-target px-3 py-1.5 rounded-xl border border-[var(--primary)] text-[var(--primary)] text-xs font-medium shrink-0"
                    >
                      {lang === 'bn' ? 'পঠিত' : 'Mark read'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
