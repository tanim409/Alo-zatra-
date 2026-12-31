import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Briefcase,
  CheckCircle2,
  Clock,
  FilePlus2,
  FolderKanban,
  LayoutDashboard,
  Lock,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { EasyApplyForm } from '../components/EasyApplyForm';
import { ErrorState } from '../components/StateViews';
import { StatusBadge } from '../components/StatusBadge';
import { SupporterTrackCard, type TrackBundle } from '../components/SupporterTrackCard';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatDhakaDateTime } from '../lib/date';
import { formatRefCode, getCaseDisplayLabel } from '../lib/caseLabel';
import type {
  AttendanceRecord,
  CaseConfirmation,
  CaseItem,
  ChildReport,
  FoodPledge,
  NotificationItem,
  ResponsibilityRequest,
} from '../types';

type TabKey =
  | 'overview'
  | 'cases'
  | 'apply'
  | 'work'
  | 'notifications'
  | 'verified'
  | 'unverified'
  | 'track'
  | 'requests';

interface UnverifiedCaseItem {
  id: string;
  case_code: string;
  status: string;
  district: string;
  target_class: string;
  primary_barrier: string;
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading dashboard">
      <div className="h-24 rounded-2xl border border-border bg-card" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-2xl border border-border bg-card" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 h-64 rounded-2xl border border-border bg-card" />
        <div className="h-64 rounded-2xl border border-border bg-card" />
      </div>
    </div>
  );
}

function FriendlyEmpty({
  message,
  buttonLabel,
  onAction,
}: {
  message: string;
  buttonLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="p-8 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] flex flex-col items-center text-center gap-3">
      <Sparkles className="w-7 h-7 text-accent" />
      <p className="text-sm text-muted max-w-sm">{message}</p>
      <button
        type="button"
        onClick={onAction}
        className="touch-target px-4 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover transition"
      >
        {buttonLabel}
      </button>
    </div>
  );
}

function DashboardCaseCard({ item }: { item: CaseItem }) {
  const { t, lang, districtLabel, barrierLabel } = useApp();
  const { user } = useAuth();
  const titleLabel = getCaseDisplayLabel(item, user?.role, lang, districtLabel);
  const totalPledged = item.needs.reduce((acc, n) => acc + Number(n.amount_pledged), 0);

  return (
    <article className="flex flex-col justify-between p-5 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] hover:border-primary/40 transition">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-primary leading-snug">{titleLabel}</h3>
            <p className="font-mono text-[11px] text-muted mt-0.5">
              {formatRefCode(item.case_code, lang)}
            </p>
          </div>
          <StatusBadge status={item.status} />
        </div>

        <div className="text-sm space-y-1">
          <p className="font-medium text-text">
            {t.ageLabel}: {item.age} {t.years} • {item.target_class}
          </p>
          <p className="text-muted">
            {districtLabel(item.district)} • {barrierLabel(item.primary_barrier)}
          </p>
        </div>

        <p className="text-xs font-medium text-primary pt-1">
          {lang === 'bn'
            ? `মোট প্রতিশ্রুতি: ৳${totalPledged.toLocaleString()}`
            : `Total pledged: ৳${totalPledged.toLocaleString()}`}
        </p>
      </div>

      <Link
        to={`/cases/${item.case_code}`}
        className="mt-5 touch-target inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover transition"
      >
        <span>{t.viewDetails}</span>
        <ArrowRight className="w-4 h-4" />
      </Link>
    </article>
  );
}

export function DashboardPage() {
  const { t, lang, lookups, districtLabel, barrierLabel } = useApp();
  const { user, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab') as TabKey | null;
  const validTabs: TabKey[] = [
    'overview',
    'cases',
    'apply',
    'work',
    'notifications',
    'verified',
    'unverified',
    'track',
    'requests',
  ];
  const [tab, setTab] = useState<TabKey>(
    rawTab && validTabs.includes(rawTab) ? rawTab : 'overview'
  );

  useEffect(() => {
    if (user?.role === 'supporter') {
      const supTabs: TabKey[] = ['verified', 'unverified', 'track', 'requests', 'notifications'];
      if (rawTab && supTabs.includes(rawTab)) {
        setTab(rawTab);
      } else if (!supTabs.includes(tab)) {
        setTab('verified');
      }
    } else if (rawTab && validTabs.includes(rawTab)) {
      setTab(rawTab);
    }
  }, [rawTab, user?.role]);
  const [applyMode, setApplyMode] = useState<'apply' | 'report'>(
    searchParams.get('mode') === 'report' ? 'report' : 'apply'
  );

  // Real API state
  const [allCases, setAllCases] = useState<CaseItem[]>([]);
  const [unverifiedCases, setUnverifiedCases] = useState<UnverifiedCaseItem[]>([]);
  const [myCases, setMyCases] = useState<CaseItem[]>([]);
  const [trackBundles, setTrackBundles] = useState<Record<string, TrackBundle>>({});
  const [myRequests, setMyRequests] = useState<ResponsibilityRequest[]>([]);
  const [queue] = useState<CaseItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Supporter Overview search & district filter
  const [supSearch, setSupSearch] = useState('');
  const [supDistrict, setSupDistrict] = useState('');

  // Cases search/filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [verifyNote, setVerifyNote] = useState('Verified after community check');
  const [storyPiiChecked, setStoryPiiChecked] = useState(true);

  // Report form state
  const [formErr, setFormErr] = useState<string | null>(null);
  const [formOk, setFormOk] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [repDistrict, setRepDistrict] = useState('dhaka');
  const [repArea, setRepArea] = useState('');
  const [repDesc, setRepDesc] = useState('');

  const selectTab = (next: TabKey) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  const loadData = async (silent = false) => {
    if (!user) return;
    if (!silent) setLoading(true);
    setError(null);
    try {
      if (user.role === 'supporter') {
        const [mine, notifs, pub, unver, reqs] = await Promise.all([
          apiFetch<CaseItem[]>('/cases/mine'),
          apiFetch<NotificationItem[]>('/notifications'),
          apiFetch<CaseItem[]>('/cases'),
          apiFetch<UnverifiedCaseItem[]>('/cases/unverified').catch(() => []),
          apiFetch<ResponsibilityRequest[]>('/responsibility/mine').catch(() => []),
        ]);
        setMyCases(mine);
        setNotifications(notifs);
        setAllCases(pub);
        setUnverifiedCases(unver);
        setMyRequests(reqs);

        // Load Track details in background without blocking initial dashboard render
        if (mine.length > 0) {
          void Promise.all(
            mine.map(async (c) => {
              const [confirmations, attendance, foodPledges] = await Promise.all([
                apiFetch<CaseConfirmation[]>(`/cases/${c.case_code}/confirmations`).catch(() => []),
                apiFetch<AttendanceRecord[]>(`/cases/${c.case_code}/attendance`).catch(() => []),
                apiFetch<FoodPledge[]>(`/cases/${c.case_code}/food-pledges`).catch(() => []),
              ]);
              return [c.case_code, { confirmations, attendance, foodPledges }] as const;
            })
          ).then((entries) => {
            setTrackBundles(Object.fromEntries(entries));
          });
        } else {
          setTrackBundles({});
        }
      } else {
        const [mine, notifs] = await Promise.all([
          apiFetch<CaseItem[]>('/cases/mine'),
          apiFetch<NotificationItem[]>('/notifications'),
        ]);
        setMyCases(mine);
        setNotifications(notifs);
        setAllCases(mine);
        setUnverifiedCases([]);
        setMyRequests([]);
        setTrackBundles({});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    const onFocus = () => void loadData(true);
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(() => void loadData(true), 60000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
    };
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

  const myCaseIds = useMemo(() => new Set(myCases.map((c) => c.id)), [myCases]);

  const supporterNeedingSupport = useMemo(() => {
    const q = supSearch.trim().toLowerCase();
    return allCases.filter((c) => {
      if (c.status !== 'verified') return false;
      if (c.responsible_supporter_id || c.responsibility_status === 'approved') return false;
      if (myCaseIds.has(c.id)) return false;
      if (supDistrict && c.district !== supDistrict) return false;
      if (!q) return true;
      return (
        c.case_code.toLowerCase().includes(q) ||
        c.district.toLowerCase().includes(q) ||
        c.target_class.toLowerCase().includes(q) ||
        c.primary_barrier.toLowerCase().includes(q)
      );
    });
  }, [allCases, myCaseIds, supSearch, supDistrict]);

  const recentActivity = useMemo(() => {
    const items: { id: string; key: string; title: string; meta: string; time: string }[] = [];
    for (const n of notifications.slice(0, 6)) {
      items.push({
        id: `n-${n.id}`,
        key: `notif-${n.title}-${n.message}`,
        title: n.title,
        meta: n.message,
        time: n.created_at,
      });
    }
    for (const c of myCases) {
      for (const ev of c.status_events ?? []) {
        items.push({
          id: `e-${ev.id}`,
          key: `ev-${c.case_code}-${ev.to_status}`,
          title: `${c.case_code}: ${ev.to_status}`,
          meta: ev.note || ev.actor_role,
          time: ev.created_at,
        });
      }
    }
    const seenKeys = new Set<string>();
    return items
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
      .filter((item) => {
        if (seenKeys.has(item.key)) return false;
        seenKeys.add(item.key);
        return true;
      })
      .slice(0, 6);
  }, [notifications, myCases]);

  const latestRequestsByCase = useMemo(() => {
    const seen = new Set<string>();
    const latest: ResponsibilityRequest[] = [];
    for (const r of myRequests) {
      const key = r.case_code || r.case_id;
      if (seen.has(key)) continue;
      seen.add(key);
      latest.push(r);
    }
    return latest;
  }, [myRequests]);

  if (authLoading) {
    return (
      <div className="py-10">
        <DashboardSkeleton />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;

  const roleLabels = {
    family: lang === 'bn' ? 'শিক্ষার্থী' : 'Student',
    supporter: lang === 'bn' ? 'সহায়তাকারী' : 'Supporter',
    admin: 'Admin',
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const primaryAction =
    user.role === 'family'
      ? {
          label: lang === 'bn' ? 'শিশুর জন্য আবেদন' : 'Apply for a child',
          onClick: () => selectTab('apply'),
        }
      : user.role === 'supporter'
      ? {
          label: lang === 'bn' ? 'কেস দেখুন' : 'Browse cases',
          onClick: () => selectTab('cases'),
        }
      : {
          label: lang === 'bn' ? 'আমার কাজ দেখুন' : 'Open My Work',
          onClick: () => selectTab('work'),
        };

  const handleVerifyCase = async (caseCode: string, decision: 'verify' | 'reject') => {
    try {
      await apiFetch(`/cases/${caseCode}/verify`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          note: verifyNote,
          story_pii_checked: storyPiiChecked,
        }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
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

  const cancelRequest = async (caseCode: string) => {
    try {
      await apiFetch(`/cases/${caseCode}/responsibility/cancel`, { method: 'POST' });
      await loadData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel request');
    }
  };

  const navItems: { key: TabKey; label: string; icon: React.ReactNode }[] =
    user.role === 'supporter'
      ? [
          {
            key: 'verified',
            label: lang === 'bn' ? 'যাচাইকৃত' : 'Verified',
            icon: <CheckCircle2 className="w-5 h-5 shrink-0" />,
          },
          {
            key: 'unverified',
            label: lang === 'bn' ? 'অযাচাইকৃত' : 'Unverified',
            icon: <Clock className="w-5 h-5 shrink-0" />,
          },
          {
            key: 'track',
            label: lang === 'bn' ? 'খোঁজখবর' : 'Track',
            icon: <Briefcase className="w-5 h-5 shrink-0" />,
          },
          {
            key: 'requests',
            label: lang === 'bn' ? 'আমার অনুরোধ' : 'My requests',
            icon: <FolderKanban className="w-5 h-5 shrink-0" />,
          },
          {
            key: 'notifications',
            label:
              lang === 'bn'
                ? `নোটিফিকেশন${unreadCount ? ` (${unreadCount})` : ''}`
                : `Notifications${unreadCount ? ` (${unreadCount})` : ''}`,
            icon: <Bell className="w-5 h-5 shrink-0" />,
          },
        ]
      : [
          {
            key: 'overview',
            label: lang === 'bn' ? 'একনজরে' : 'Overview',
            icon: <LayoutDashboard className="w-5 h-5 shrink-0" />,
          },
          {
            key: 'apply',
            label: lang === 'bn' ? 'আবেদন/রিপোর্ট' : 'Apply/Report',
            icon: <FilePlus2 className="w-5 h-5 shrink-0" />,
          },
          {
            key: 'work',
            label: lang === 'bn' ? 'আমার আবেদন' : 'My application',
            icon: <Briefcase className="w-5 h-5 shrink-0" />,
          },
          {
            key: 'notifications',
            label:
              lang === 'bn'
                ? `নোটিফিকেশন${unreadCount ? ` (${unreadCount})` : ''}`
                : `Notifications${unreadCount ? ` (${unreadCount})` : ''}`,
            icon: <Bell className="w-5 h-5 shrink-0" />,
          },
        ];

  return (
    <div className="py-8 pb-24 md:pb-10 space-y-6">
      {/* Desktop Top Menu (Student & Supporter now use the main navbar + bottom bar) */}
      {user.role !== 'family' && user.role !== 'supporter' && (
        <>
          <nav
            aria-label="Dashboard navigation"
            className={`hidden md:grid gap-3 ${
              navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-5'
            }`}
          >
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => selectTab(item.key)}
                className={`touch-target flex items-center justify-center gap-2.5 px-4 py-3.5 rounded-2xl border text-sm font-semibold shadow-[0_1px_3px_rgba(23,32,29,0.05)] transition ${
                  tab === item.key
                    ? 'bg-primary text-white border-primary'
                    : 'bg-card border-border text-text hover:bg-soft hover:text-primary'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          {/* Mobile Bottom Bar */}
          <nav
            aria-label="Dashboard mobile navigation"
            className={`md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card px-2 py-1.5 grid gap-1 ${
              navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-5'
            }`}
          >
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => selectTab(item.key)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-[10px] text-[11px] font-medium px-1 transition ${
                  tab === item.key ? 'bg-soft text-primary' : 'text-muted'
                }`}
              >
                {item.icon}
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            ))}
          </nav>
        </>
      )}

      {/* Main Panel */}
      <div className="w-full space-y-6">
        {error && <ErrorState message={error} onRetry={loadData} />}

        {/* SUPPORTER TAB: VERIFIED */}
        {user.role === 'supporter' && tab === 'verified' && (
          <section className="space-y-6">
            <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold">
                  {lang === 'bn' ? 'যাচাইকৃত শিশু (কেউ নেয়নি)' : 'Verified children needing support'}
                </h1>
                <p className="text-xs text-muted mt-1">
                  {lang === 'bn'
                    ? 'এখানে দায়িত্ব নিতে বা উপকরণ/খাদ্য সহায়তার প্রতিশ্রুতি দিতে পারবেন।'
                    : 'Verified cases with no responsible supporter yet. Open a case to pledge or request responsibility.'}
                </p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-soft text-primary self-start sm:self-center">
                {supporterNeedingSupport.length} {lang === 'bn' ? 'টি কেস' : 'cases'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
              <input
                type="search"
                value={supSearch}
                onChange={(e) => setSupSearch(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'কেস কোড, শ্রেণি বা বাধা খুঁজুন...'
                    : 'Search by case code, class, barrier...'
                }
                className="touch-target px-3.5 py-2 rounded-[10px] border border-border bg-bg text-sm"
              />
              <select
                value={supDistrict}
                onChange={(e) => setSupDistrict(e.target.value)}
                className="touch-target px-3.5 py-2 rounded-[10px] border border-border bg-bg text-sm"
              >
                <option value="">{lang === 'bn' ? 'সব জেলা' : 'All districts'}</option>
                {lookups?.districts.map((d) => (
                  <option key={d.code} value={d.code}>
                    {lang === 'bn' ? d.name_bn : d.name_en}
                  </option>
                ))}
              </select>
            </div>

            {loading ? (
              <DashboardSkeleton />
            ) : supporterNeedingSupport.length === 0 ? (
              <FriendlyEmpty
                message={
                  lang === 'bn'
                    ? 'এই মুহূর্তে কোনো যাচাইকৃত কেস বাকি নেই।'
                    : 'No verified cases without a supporter match your filter.'
                }
                buttonLabel={lang === 'bn' ? 'ফিল্টার মুছুন' : 'Clear filters'}
                onAction={() => {
                  setSupSearch('');
                  setSupDistrict('');
                }}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {supporterNeedingSupport.map((c) => (
                  <DashboardCaseCard key={c.id} item={c} />
                ))}
              </div>
            )}
          </section>
        )}

        {/* SUPPORTER TAB: UNVERIFIED (read-only: case_code, district, class, barrier only) */}
        {user.role === 'supporter' && tab === 'unverified' && (
          <section className="space-y-6">
            <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
              <h1 className="text-xl font-bold">
                {lang === 'bn' ? 'অযাচাইকৃত আবেদন (শুধু দেখা)' : 'Unverified applications (view only)'}
              </h1>
              <p className="text-xs text-muted mt-1">
                {lang === 'bn'
                  ? 'অ্যাডমিনের যাচাই বাকি। বিস্তারিত দেখতে যেকোনো কার্ডে ক্লিক করুন (ব্যক্তিগত তথ্য গোপন থাকবে এবং যাচাইয়ের পর সাহায্য করা যাবে)।'
                  : 'Waiting for admin verification. Click any card to view details (private info stays hidden; actions unlock after verification).'}
              </p>
            </div>

            {loading ? (
              <DashboardSkeleton />
            ) : unverifiedCases.length === 0 ? (
              <div className="p-8 rounded-2xl border border-border bg-card text-center text-sm text-muted">
                {lang === 'bn' ? 'কোনো অযাচাইকৃত আবেদন নেই।' : 'No unverified applications right now.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {unverifiedCases.map((c) => (
                  <Link
                    key={c.id}
                    to={`/cases/${c.case_code}`}
                    className="block p-5 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] hover:border-primary/50 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-primary leading-snug">
                          {districtLabel(c.district)} • {c.target_class}
                        </h3>
                        <p className="font-mono text-[11px] text-muted mt-0.5">
                          {formatRefCode(c.case_code, lang)}
                        </p>
                      </div>
                      <StatusBadge status="submitted" />
                    </div>
                    <p className="text-xs text-muted">{barrierLabel(c.primary_barrier)}</p>
                    <p className="text-[11px] text-muted pt-1 border-t border-border">
                      {lang === 'bn' ? 'বিস্তারিত দেখতে ক্লিক করুন • যাচাই বাকি' : 'Click to view details • Awaiting verification'}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {/* SUPPORTER TAB: TRACK (my approved children) */}
        {user.role === 'supporter' && tab === 'track' && (
          <section className="space-y-6">
            <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
              <h1 className="text-xl font-bold">
                {lang === 'bn' ? 'খোঁজখবর — আমার অনুমোদিত শিশু' : 'Track — My Approved Children'}
              </h1>
              <p className="text-xs text-muted mt-1">
                {lang === 'bn'
                  ? 'ভর্তি, ফি রসিদ, মাসিক উপস্থিতি ও খাবার সরবরাহ এখান থেকে পরিচালনা করুন।'
                  : 'Manage admission proof, fee receipt, monthly attendance, and food delivery status.'}
              </p>
            </div>

            {loading ? (
              <DashboardSkeleton />
            ) : myCases.length === 0 ? (
              <FriendlyEmpty
                message={
                  lang === 'bn'
                    ? 'আপনার এখনো কোনো অনুমোদিত শিশু নেই।'
                    : 'You do not have any approved children yet.'
                }
                buttonLabel={lang === 'bn' ? 'যাচাইকৃত কেস দেখুন' : 'Browse Verified cases'}
                onAction={() => selectTab('verified')}
              />
            ) : (
              <div className="space-y-6">
                {myCases.map((c) => (
                  <SupporterTrackCard
                    key={c.id}
                    item={c}
                    bundle={trackBundles[c.case_code]}
                    onReload={() => loadData(true)}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* SUPPORTER TAB: MY REQUESTS (latest status per case + cancel) */}
        {user.role === 'supporter' && tab === 'requests' && (
          <section className="space-y-6">
            <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
              <h1 className="text-xl font-bold">
                {lang === 'bn' ? 'আমার দায়িত্বের অনুরোধ' : 'My Responsibility Requests'}
              </h1>
              <p className="text-xs text-muted mt-1">
                {lang === 'bn'
                  ? 'প্রতিটি কেসের সর্বশেষ অনুরোধের অবস্থা। অপেক্ষমাণ অনুরোধ বাতিল করা যাবে।'
                  : 'Latest status per case. Pending requests can be cancelled.'}
              </p>
            </div>

            {loading ? (
              <DashboardSkeleton />
            ) : latestRequestsByCase.length === 0 ? (
              <FriendlyEmpty
                message={
                  lang === 'bn'
                    ? 'আপনি এখনো কোনো দায়িত্বের অনুরোধ পাঠাননি।'
                    : 'No responsibility requests submitted yet.'
                }
                buttonLabel={lang === 'bn' ? 'যাচাইকৃত কেস দেখুন' : 'Browse Verified cases'}
                onAction={() => selectTab('verified')}
              />
            ) : (
              <div className="space-y-3">
                {latestRequestsByCase.map((req) => (
                  <div
                    key={req.id}
                    className="p-5 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] hover:border-primary/40 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <Link
                      to={req.case_code ? `/cases/${req.case_code}` : '#'}
                      onClick={(e) => {
                        if (!req.case_code) e.preventDefault();
                      }}
                      className="flex-1 min-w-0 space-y-1 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-sm font-bold text-primary underline">
                          {req.case_code || req.case_id}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                            req.status === 'approved'
                              ? 'bg-soft text-primary'
                              : req.status === 'rejected'
                              ? 'bg-[#FDECEC] text-[#8F2424]'
                              : req.status === 'cancelled'
                              ? 'bg-bg text-muted border border-border'
                              : 'bg-[#FFF5EB] text-[#9A4B16]'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="text-xs text-muted">
                        {req.duration_months} {lang === 'bn' ? 'মাস' : 'months'}
                        {req.offered_monthly_amount
                          ? ` • ${lang === 'bn' ? 'মাসিক' : 'Monthly'}: ৳${Number(req.offered_monthly_amount).toLocaleString()}`
                          : ''}
                        {req.offered_one_time_amount
                          ? ` • ${lang === 'bn' ? 'এককালীন' : 'One-time'}: ৳${Number(req.offered_one_time_amount).toLocaleString()}`
                          : ''}
                        {(req.offered_amount || req.total_cost)
                          ? ` • ${lang === 'bn' ? 'মোট' : 'Total'}: ৳${Number(req.offered_amount || req.total_cost || 0).toLocaleString()}`
                          : ''}
                        {req.status === 'proposed' && req.proposed_amount
                          ? ` • ${lang === 'bn' ? 'প্রস্তাবিত মোট' : 'Proposed total'}: ৳${Number(req.proposed_amount).toLocaleString()}`
                          : ''}
                        {req.status === 'approved' && req.approved_amount
                          ? ` • ${lang === 'bn' ? 'অনুমোদিত মোট' : 'Approved total'}: ৳${Number(req.approved_amount).toLocaleString()}`
                          : ''}
                      </p>
                      <p className="text-[11px] text-muted">
                        {lang === 'bn' ? 'জমার সময়:' : 'Submitted:'}{' '}
                        {formatDhakaDateTime(req.created_at, lang)}
                        {req.reviewed_at
                          ? ` • ${lang === 'bn' ? 'সিদ্ধান্ত:' : 'Decision:'} ${formatDhakaDateTime(req.reviewed_at, lang)}`
                          : ''}
                      </p>
                      {req.proposal_note && req.status === 'proposed' && (
                        <p className="text-xs text-[#9A4B16]">Proposal: {req.proposal_note}</p>
                      )}
                      {req.decision_reason && (
                        <p className="text-xs text-muted">{req.decision_reason}</p>
                      )}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {req.case_code && (
                        <Link
                          to={`/cases/${req.case_code}`}
                          className="touch-target inline-flex items-center px-3.5 py-2 rounded-[10px] border border-primary text-primary text-xs font-medium hover:bg-soft transition"
                        >
                          {lang === 'bn' ? 'কেস দেখুন' : 'Open case'}
                        </Link>
                      )}
                      {req.status === 'proposed' && req.case_code && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void (async () => {
                                try {
                                  await apiFetch(`/cases/${req.case_code}/responsibility/respond`, {
                                    method: 'POST',
                                    body: JSON.stringify({ decision: 'accept' }),
                                  });
                                  await loadData(true);
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Failed to accept');
                                }
                              })()
                            }
                            className="touch-target px-3.5 py-2 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover transition"
                          >
                            {lang === 'bn' ? 'গ্রহণ করুন' : 'Accept'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void (async () => {
                                try {
                                  await apiFetch(`/cases/${req.case_code}/responsibility/respond`, {
                                    method: 'POST',
                                    body: JSON.stringify({ decision: 'decline' }),
                                  });
                                  await loadData(true);
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Failed to decline');
                                }
                              })()
                            }
                            className="touch-target px-3.5 py-2 rounded-[10px] border border-[#F5C2C2] text-[#8F2424] text-xs font-medium hover:bg-[#FDECEC] transition"
                          >
                            {lang === 'bn' ? 'প্রত্যাখ্যান' : 'Decline'}
                          </button>
                        </>
                      )}
                      {req.status === 'pending' && req.case_code && (
                        <button
                          type="button"
                          onClick={() => void cancelRequest(req.case_code!)}
                          className="touch-target px-3.5 py-2 rounded-[10px] border border-[#F5C2C2] text-[#8F2424] text-xs font-medium hover:bg-[#FDECEC] transition"
                        >
                          {lang === 'bn' ? 'বাতিল করুন' : 'Cancel'}
                        </button>
                      )}
                      {req.status === 'approved' && req.case_code && (
                        <button
                          type="button"
                          onClick={() => selectTab('track')}
                          className="touch-target px-3.5 py-2 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover transition"
                        >
                          {lang === 'bn' ? 'খোঁজখবর দেখুন' : 'Open in Track'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB: OVERVIEW */}
        {tab === 'overview' && (
          <>
            {loading ? (
              <DashboardSkeleton />
            ) : user.role === 'supporter' ? (
              <div className="space-y-6">
                {/* 1. Welcome row (Supporter — no Apply card, no generic stat cards) */}
                <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h1 className="text-2xl font-bold">
                        {lang === 'bn'
                          ? `স্বাগতম, ${user.full_name}`
                          : `Welcome, ${user.full_name}`}
                      </h1>
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-soft text-primary">
                        {roleLabels[user.role]}
                      </span>
                    </div>
                    <p className="text-xs text-muted">
                      Status: <strong className="text-text">{user.status}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={primaryAction.onClick}
                    className="touch-target inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover transition shrink-0"
                  >
                    <span>{primaryAction.label}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </section>

                {/* 2. Children who need support (verified, no supporter yet) with search & district filter */}
                <section className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold">
                        {lang === 'bn' ? 'সহায়তা প্রয়োজন এমন শিশু' : 'Children who need support'}
                      </h2>
                      <p className="text-xs text-muted">
                        {lang === 'bn'
                          ? 'যাচাইকৃত কেস যাদের এখনো কোনো দায়িত্বপ্রাপ্ত সহায়তাকারী নেই'
                          : 'Verified cases waiting for a responsible supporter'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
                    <input
                      type="search"
                      value={supSearch}
                      onChange={(e) => setSupSearch(e.target.value)}
                      placeholder={
                        lang === 'bn'
                          ? 'কেস কোড, শ্রেণি বা বাধা খুঁজুন...'
                          : 'Search by case code, class, barrier...'
                      }
                      className="touch-target px-3.5 py-2 rounded-[10px] border border-border bg-bg text-sm"
                    />
                    <select
                      value={supDistrict}
                      onChange={(e) => setSupDistrict(e.target.value)}
                      className="touch-target px-3.5 py-2 rounded-[10px] border border-border bg-bg text-sm"
                    >
                      <option value="">{lang === 'bn' ? 'সব জেলা' : 'All districts'}</option>
                      {lookups?.districts.map((d) => (
                        <option key={d.code} value={d.code}>
                          {lang === 'bn' ? d.name_bn : d.name_en}
                        </option>
                      ))}
                    </select>
                  </div>

                  {supporterNeedingSupport.length === 0 ? (
                    <FriendlyEmpty
                      message={
                        lang === 'bn'
                          ? 'এই ফিল্টারে কোনো যাচাইকৃত কেস পাওয়া যায়নি।'
                          : 'No verified cases waiting for support match your filter.'
                      }
                      buttonLabel={lang === 'bn' ? 'ফিল্টার মুছুন' : 'Clear filters'}
                      onAction={() => {
                        setSupSearch('');
                        setSupDistrict('');
                      }}
                    />
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {supporterNeedingSupport.map((c) => (
                        <DashboardCaseCard key={c.id} item={c} />
                      ))}
                    </div>
                  )}
                </section>

                {/* 3. My children + My request status */}
                <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 space-y-4">
                    <h2 className="text-lg font-bold">
                      {lang === 'bn' ? 'আমার দায়িত্বপ্রাপ্ত শিশু' : 'My children'}
                    </h2>
                    {myCases.length === 0 ? (
                      <FriendlyEmpty
                        message={
                          lang === 'bn'
                            ? 'আপনি এখনো কোনো শিশুর দায়িত্ব নেননি।'
                            : 'You have not taken responsibility for a child yet.'
                        }
                        buttonLabel={lang === 'bn' ? 'কেস দেখুন' : 'Browse cases'}
                        onAction={() => selectTab('cases')}
                      />
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {myCases.map((c) => (
                          <DashboardCaseCard key={c.id} item={c} />
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4 h-fit">
                    <h2 className="text-lg font-bold">
                      {lang === 'bn' ? 'আমার আবেদনের অবস্থা' : 'My request status'}
                    </h2>
                    {myRequests.length === 0 ? (
                      <p className="text-sm text-muted">
                        {lang === 'bn'
                          ? 'এখনো কোনো দায়িত্বের আবেদন করা হয়নি।'
                          : 'No responsibility requests submitted yet.'}
                      </p>
                    ) : (
                      <ul className="space-y-3">
                        {myRequests.map((req) => (
                          <li
                            key={req.id}
                            className="p-3.5 rounded-xl border border-border bg-bg space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <Link
                                to={`/cases/${req.case_code || ''}`}
                                className="font-mono text-sm font-semibold text-primary underline"
                              >
                                {req.case_code || req.case_id}
                              </Link>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                                  req.status === 'approved'
                                    ? 'bg-soft text-primary'
                                    : req.status === 'rejected'
                                    ? 'bg-[#FDECEC] text-[#8F2424]'
                                    : 'bg-[#FFF5EB] text-[#9A4B16]'
                                }`}
                              >
                                {req.status}
                              </span>
                            </div>
                            <p className="text-xs text-muted">
                              {req.support_type} • {req.duration_months} mo
                            </p>
                            {req.decision_reason && (
                              <p className="text-xs text-muted">{req.decision_reason}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Family: 1. Apply and Report cards first */}
                <section className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <button
                    type="button"
                    onClick={() => {
                      setApplyMode('apply');
                      selectTab('apply');
                    }}
                    className="p-6 rounded-2xl border border-primary/30 bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] hover:border-primary hover:bg-soft/40 transition text-left flex items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-2 text-lg font-bold text-primary">
                        <FilePlus2 className="w-6 h-6 text-accent" />
                        <span>
                          {lang === 'bn' ? 'শিশুর জন্য আবেদন করুন' : 'Apply for a child'}
                        </span>
                      </span>
                      <p className="text-sm text-muted">
                        {lang === 'bn'
                          ? 'সহজ ৪ ধাপে শিশুর তথ্য জমা দিন'
                          : 'Submit a child application in 4 easy steps'}
                      </p>
                    </div>
                    <ArrowRight className="w-5 h-5 text-primary shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setApplyMode('report');
                      selectTab('apply');
                    }}
                    className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] hover:border-primary hover:bg-soft/40 transition text-left flex items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-2 text-lg font-bold text-text">
                        <ShieldAlert className="w-6 h-6 text-accent" />
                        <span>{lang === 'bn' ? 'শিশু রিপোর্ট করুন' : 'Report a child'}</span>
                      </span>
                      <p className="text-sm text-muted">
                        {lang === 'bn'
                          ? 'রাস্তায় বা কাজে থাকা শিশুর তথ্য জানান'
                          : 'Safely report an out-of-school child'}
                      </p>
                    </div>
                    <ArrowRight className="w-5 h-5 text-primary shrink-0" />
                  </button>
                </section>

                {/* 2. Welcome row (Family — no generic stat cards) */}
                <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h1 className="text-2xl font-bold">
                        {lang === 'bn'
                          ? `স্বাগতম, ${user.full_name}`
                          : `Welcome, ${user.full_name}`}
                      </h1>
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-soft text-primary">
                        {roleLabels[user.role]}
                      </span>
                    </div>
                    <p className="text-xs text-muted">
                      Status: <strong className="text-text">{user.status}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={primaryAction.onClick}
                    className="touch-target inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover transition shrink-0"
                  >
                    <span>{primaryAction.label}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </section>

                {/* 3. Only my own applications + Recent activity */}
                <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 space-y-4">
                    <h2 className="text-lg font-bold">
                      {lang === 'bn' ? 'আমার আবেদনসমূহ' : 'My applications'}
                    </h2>
                    {myCases.length === 0 ? (
                      <FriendlyEmpty
                        message={
                          lang === 'bn'
                            ? 'আপনি এখনো কোনো শিশুর জন্য আবেদন করেননি।'
                            : 'You have not submitted any applications yet.'
                        }
                        buttonLabel={lang === 'bn' ? 'আবেদন করুন' : 'Apply for a child'}
                        onAction={() => {
                          setApplyMode('apply');
                          selectTab('apply');
                        }}
                      />
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {myCases.map((c) => (
                          <DashboardCaseCard key={c.id} item={c} />
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4 h-fit">
                    <h2 className="text-lg font-bold">
                      {lang === 'bn' ? 'সাম্প্রতিক কার্যক্রম' : 'Recent activity'}
                    </h2>
                    {recentActivity.length === 0 ? (
                      <p className="text-sm text-muted">
                        {lang === 'bn' ? 'এখনো কোনো কার্যক্রম নেই।' : 'No recent activity yet.'}
                      </p>
                    ) : (
                      <ol className="space-y-3 border-l-2 border-border pl-4">
                        {recentActivity.map((act) => (
                          <li key={act.id} className="text-xs space-y-0.5">
                            <p className="font-semibold text-text flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-accent shrink-0" />
                              <span>{act.title}</span>
                            </p>
                            <p className="text-muted line-clamp-2">{act.meta}</p>
                            <p className="text-[11px] text-muted">
                              {new Date(act.time).toLocaleDateString()}
                            </p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </section>
              </div>
            )}
          </>
        )}

        {/* TAB: CASES */}
        {tab === 'cases' && user.role !== 'family' && (
          <section className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'কেস কোড, জেলা বা বাধা খুঁজুন...'
                    : 'Search by code, district, barrier...'
                }
                className="touch-target px-3.5 py-2 rounded-[10px] border border-border bg-bg text-sm"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="touch-target px-3.5 py-2 rounded-[10px] border border-border bg-bg text-sm"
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
              <DashboardSkeleton />
            ) : filteredCases.length === 0 ? (
              <FriendlyEmpty
                message={t.emptyCases}
                buttonLabel={lang === 'bn' ? 'ফিল্টার মুছুন' : 'Clear filters'}
                onAction={() => {
                  setSearchQuery('');
                  setStatusFilter('');
                }}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredCases.map((c) => (
                  <DashboardCaseCard key={c.id} item={c} />
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB: APPLY / REPORT */}
        {tab === 'apply' && user.role !== 'supporter' && (
          <section className="space-y-6">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setApplyMode('apply');
                  setFormErr(null);
                  setFormOk(null);
                }}
                className={`touch-target px-4 py-2 rounded-[10px] border text-sm font-medium transition ${
                  applyMode === 'apply'
                    ? 'bg-primary text-white border-primary'
                    : 'bg-card border-border hover:bg-soft'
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
                className={`touch-target px-4 py-2 rounded-[10px] border text-sm font-medium transition ${
                  applyMode === 'report'
                    ? 'bg-primary text-white border-primary'
                    : 'bg-card border-border hover:bg-soft'
                }`}
              >
                {lang === 'bn' ? 'শিশু রিপোর্ট করুন' : 'Report a child'}
              </button>
            </div>

            {formErr && <ErrorState message={formErr} />}
            {formOk && (
              <div className="p-4 rounded-2xl border border-primary/40 bg-soft text-primary text-sm flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{formOk}</span>
              </div>
            )}

            {applyMode === 'apply' ? (
              <EasyApplyForm onSuccess={() => void loadData(true)} />
            ) : (
              <form
                onSubmit={handleReportSubmit}
                className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4 max-w-2xl"
              >
                <div className="flex items-start gap-2.5 text-xs text-muted">
                  <ShieldAlert className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                  <span>
                    {lang === 'bn'
                      ? 'সতর্কতা: অভিভাবকের অনুমতি ছাড়া ছবি তুলবেন না। সঠিক অবস্থান শুধু যাচাইকৃত সংস্থা দেখতে পাবে।'
                      : 'Safety notice: Do not photograph a child without consent. Exact area is visible only to verified organisations.'}
                  </span>
                </div>
                <select
                  value={repDistrict}
                  onChange={(e) => setRepDistrict(e.target.value)}
                  className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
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
                  className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                />
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  placeholder={lang === 'bn' ? 'পরিস্থিতির বিবরণ *' : 'Situation description *'}
                  value={repDesc}
                  onChange={(e) => setRepDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="touch-target px-5 py-2.5 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-60 transition"
                >
                  {lang === 'bn' ? 'রিপোর্ট জমা দিন' : 'Submit Report'}
                </button>
              </form>
            )}
          </section>
        )}

        {/* TAB: MY WORK */}
        {tab === 'work' && (
          <section className="space-y-6">
            <div className="space-y-4">
              <h2 className="text-lg font-bold">
                {user.role === 'family'
                  ? lang === 'bn'
                    ? 'আমার জমাকৃত আবেদন'
                    : 'My Applications'
                  : lang === 'bn'
                  ? 'আমার দায়িত্বপ্রাপ্ত কেস'
                  : 'My Responsible Cases'}
              </h2>
              {loading ? (
                <DashboardSkeleton />
              ) : myCases.length === 0 ? (
                <FriendlyEmpty
                  message={
                    lang === 'bn'
                      ? 'আপনার তালিকায় এখনো কোনো কেস নেই।'
                      : 'No cases in your work list yet.'
                  }
                  buttonLabel={
                    user.role === 'family'
                      ? lang === 'bn'
                        ? 'নতুন আবেদন'
                        : 'Apply for a child'
                      : lang === 'bn'
                      ? 'কেস দেখুন'
                      : 'Browse cases'
                  }
                  onAction={() => selectTab(user.role === 'family' ? 'apply' : 'cases')}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {myCases.map((c) => (
                    <DashboardCaseCard key={c.id} item={c} />
                  ))}
                </div>
              )}
            </div>

            {user.role === 'supporter' && (
              <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
                <h2 className="text-lg font-bold">
                  {lang === 'bn' ? 'যাচাইয়ের অপেক্ষায় থাকা কেস' : 'Verification Queue'}
                </h2>
                {user.status !== 'verified' ? (
                  <p className="flex items-center gap-2 text-sm text-muted">
                    <Lock className="w-4 h-4 text-accent shrink-0" />
                    <span>
                      {lang === 'bn'
                        ? 'লক করা: কেস যাচাই করতে আপনার অ্যাকাউন্টটি অ্যাডমিন দ্বারা যাচাইকৃত হতে হবে।'
                        : 'Locked: Your account must be verified by an admin before you can verify cases.'}
                    </span>
                  </p>
                ) : queue.length === 0 ? (
                  <p className="text-sm text-muted">
                    {lang === 'bn'
                      ? 'যাচাইয়ের জন্য কোনো কেস নেই।'
                      : 'No cases waiting for verification.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={verifyNote}
                      onChange={(e) => setVerifyNote(e.target.value)}
                      placeholder="Verification note"
                      className="touch-target w-full sm:w-80 px-3 py-1.5 rounded-[10px] border border-border bg-bg text-xs"
                    />
                    <label className="flex items-center gap-2 text-xs text-muted">
                      <input
                        type="checkbox"
                        checked={storyPiiChecked}
                        onChange={(e) => setStoryPiiChecked(e.target.checked)}
                        className="w-4 h-4 accent-primary"
                      />
                      <span>
                        {lang === 'bn'
                          ? 'বিবরণে কোনো ব্যক্তিগত পরিচয় তথ্য নেই তা নিশ্চিত করেছি'
                          : 'Confirmed story contains no identifying details before publishing'}
                      </span>
                    </label>
                    {queue.map((c) => (
                      <div
                        key={c.id}
                        className="p-4 rounded-2xl border border-border bg-bg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="text-sm">
                          <strong className="font-mono text-primary">{c.case_code}</strong> •{' '}
                          {t.ageLabel}: {c.age} • {c.target_class} • {districtLabel(c.district)}
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleVerifyCase(c.case_code, 'verify')}
                            className="touch-target px-4 py-1.5 rounded-[10px] bg-primary text-white text-xs font-medium hover:bg-primary-hover transition"
                          >
                            {lang === 'bn' ? 'যাচাই করুন' : 'Verify'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleVerifyCase(c.case_code, 'reject')}
                            className="touch-target px-4 py-1.5 rounded-[10px] border border-[#F5C2C2] text-[#8F2424] text-xs font-medium hover:bg-[#FDECEC] transition"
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

        {/* TAB: NOTIFICATIONS */}
        {tab === 'notifications' && (
          <section className="space-y-4">
            {loading ? (
              <DashboardSkeleton />
            ) : notifications.length === 0 ? (
              <FriendlyEmpty
                message={lang === 'bn' ? 'কোনো নোটিফিকেশন নেই।' : 'No notifications yet.'}
                buttonLabel={lang === 'bn' ? 'ওভারভিউতে ফিরুন' : 'Back to Overview'}
                onAction={() => selectTab('overview')}
              />
            ) : (
              <ul className="space-y-3">
                {notifications.map((n) => {
                  const matched = [...myCases, ...allCases].find((c) => c.id === n.case_id);
                  const friendlyLabel = matched
                    ? getCaseDisplayLabel(matched, user.role, lang, districtLabel)
                    : null;
                  const displayTitle =
                    matched && friendlyLabel
                      ? n.title.replace(matched.case_code, friendlyLabel)
                      : n.title;
                  const displayMessage =
                    matched && friendlyLabel
                      ? n.message.replace(matched.case_code, friendlyLabel)
                      : n.message;
                  return (
                    <li
                      key={n.id}
                      className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm shadow-[0_1px_3px_rgba(23,32,29,0.05)] ${
                        n.is_read
                          ? 'border-border bg-card text-muted'
                          : 'border-primary/30 bg-soft text-text'
                      }`}
                    >
                      <div>
                        <p className="font-semibold">{displayTitle}</p>
                        <p className="text-xs mt-0.5">{displayMessage}</p>
                        {matched && (
                          <p className="font-mono text-[11px] text-muted mt-1">
                            {formatRefCode(matched.case_code, lang)}
                          </p>
                        )}
                      </div>
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={() => void markNotifRead(n.id)}
                          className="touch-target px-3.5 py-1.5 rounded-[10px] border border-primary text-primary text-xs font-medium hover:bg-card transition shrink-0"
                        >
                          {lang === 'bn' ? 'পঠিত' : 'Mark read'}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
