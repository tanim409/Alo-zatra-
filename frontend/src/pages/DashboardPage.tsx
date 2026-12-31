import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Briefcase,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  FilePlus2,
  FolderKanban,
  LayoutDashboard,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AdminConsole } from './AdminPage';
import { ErrorState } from '../components/StateViews';
import { StatusBadge } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { CaseItem, ChildReport, NotificationItem } from '../types';

type TabKey = 'overview' | 'cases' | 'apply' | 'work' | 'notifications' | 'admin';

interface NeedDraft {
  need_type: string;
  description: string;
  amount_required: string;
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
  const { t, districtLabel, barrierLabel } = useApp();
  const totalReq = item.needs.reduce((acc, n) => acc + Number(n.amount_required), 0);
  const totalPledged = item.needs.reduce((acc, n) => acc + Number(n.amount_pledged), 0);
  const pct = totalReq > 0 ? Math.min(100, Math.round((totalPledged / totalReq) * 100)) : 0;

  return (
    <article className="flex flex-col justify-between p-5 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] hover:border-primary/40 transition">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-sm font-semibold text-primary">{item.case_code}</span>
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

        {/* Funding progress bar */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{totalReq > 0 ? `৳${totalPledged.toLocaleString()} / ৳${totalReq.toLocaleString()}` : 'No financial needs'}</span>
            <span className="font-semibold text-primary">{pct}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-soft overflow-hidden">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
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
  const { t, lang, lookups, districtLabel, barrierLabel, needLabel } = useApp();
  const { user, loading: authLoading, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab') as TabKey | null;
  const validTabs: TabKey[] = ['overview', 'cases', 'apply', 'work', 'notifications', 'admin'];
  const [tab, setTab] = useState<TabKey>(
    rawTab && validTabs.includes(rawTab) ? rawTab : 'overview'
  );

  useEffect(() => {
    if (rawTab && validTabs.includes(rawTab)) {
      setTab(rawTab);
    }
  }, [rawTab]);
  const [applyMode, setApplyMode] = useState<'apply' | 'report'>(
    searchParams.get('mode') === 'report' ? 'report' : 'apply'
  );

  // Real API state
  const [allCases, setAllCases] = useState<CaseItem[]>([]);
  const [myCases, setMyCases] = useState<CaseItem[]>([]);
  const [queue, setQueue] = useState<CaseItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Cases search/filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [verifyNote, setVerifyNote] = useState('Verified after community check');

  // Apply form state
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
  const [currentSituation, setCurrentSituation] = useState('');
  const [dailyWorkType, setDailyWorkType] = useState('');
  const [dailyWorkHours, setDailyWorkHours] = useState('0');
  const [workplaceName, setWorkplaceName] = useState('');
  const [familySituation, setFamilySituation] = useState('');
  const [reasonNotAttending, setReasonNotAttending] = useState('');
  const [estimatedMonthlyCost, setEstimatedMonthlyCost] = useState('1500');
  const [story, setStory] = useState('');
  const [storyPiiChecked, setStoryPiiChecked] = useState(true);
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

  const loadData = async (silent = false) => {
    if (!user) return;
    if (!silent) setLoading(true);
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

      if (
        user.role === 'admin' ||
        ((user.role === 'school' || user.role === 'supporter') && user.status === 'verified')
      ) {
        const q = await apiFetch<CaseItem[]>('/cases/queue').catch(() => []);
        setQueue(q);
      } else {
        setQueue([]);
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
    const timer = window.setInterval(() => void loadData(true), 15000);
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

  const needsActionList = useMemo(() => {
    if (!user) return [];
    const nextStepFor = (c: CaseItem): string => {
      switch (c.status) {
        case 'submitted':
          return user.role === 'family'
            ? lang === 'bn'
              ? 'যাচাইয়ের অপেক্ষায় আছে'
              : 'Waiting for school or NGO verification'
            : lang === 'bn'
            ? 'যাচাই প্রয়োজন'
            : 'Needs verification review';
        case 'verified':
          return user.role === 'supporter'
            ? lang === 'bn'
              ? 'সহায়তা বা দায়িত্ব গ্রহণের জন্য প্রস্তুত'
              : 'Ready for item pledge or responsibility request'
            : lang === 'bn'
            ? 'সহায়তাকারীর অপেক্ষায় আছে'
            : 'Verified and waiting for a supporter';
        case 'accepted':
          return user.role === 'school' || user.role === 'admin'
            ? lang === 'bn'
              ? 'ভর্তি নিশ্চিত করুন'
              : 'Confirm student admission'
            : lang === 'bn'
            ? 'স্কুল ভর্তির প্রক্রিয়া চলছে'
            : 'Awaiting school admission confirmation';
        case 'admitted':
          return user.role === 'school' || user.role === 'admin'
            ? lang === 'bn'
              ? 'ফি প্রাপ্তি ও উপস্থিতি আপডেট করুন'
              : 'Confirm fee receipt or enter monthly attendance'
            : lang === 'bn'
            ? 'ভর্তি সম্পন্ন — মাসিক উপস্থিতি চলমান'
            : 'Admitted — monthly attendance tracking active';
        case 'fees_paid':
          return user.role === 'school' || user.role === 'admin'
            ? lang === 'bn'
              ? 'উপস্থিতি আপডেট করুন বা সম্পন্ন করুন'
              : 'Enter attendance or mark case completed'
            : lang === 'bn'
            ? 'ফি পরিশোধিত — উপস্থিতি চলমান'
            : 'Fees paid — attendance tracking active';
        default:
          return lang === 'bn' ? 'বিস্তারিত দেখুন' : 'View case details';
      }
    };

    const rawSource =
      user.role === 'family'
        ? myCases
        : user.role === 'supporter'
        ? [...queue, ...myCases, ...allCases.filter((c) => c.status === 'verified')]
        : [...queue, ...myCases];

    const seen = new Set<string>();
    const unique: { caseItem: CaseItem; nextLine: string }[] = [];
    for (const c of rawSource) {
      if (seen.has(c.id)) continue;
      if (['completed', 'rejected', 'withdrawn'].includes(c.status)) continue;
      seen.add(c.id);
      unique.push({ caseItem: c, nextLine: nextStepFor(c) });
      if (unique.length >= 5) break;
    }
    return unique;
  }, [user, myCases, queue, allCases, lang]);

  const activeCases = useMemo(
    () =>
      allCases.filter((c) => !['rejected', 'withdrawn', 'completed'].includes(c.status)),
    [allCases]
  );

  const recentActivity = useMemo(() => {
    const items: { id: string; title: string; meta: string; time: string }[] = [];
    for (const n of notifications.slice(0, 4)) {
      items.push({
        id: `n-${n.id}`,
        title: n.title,
        meta: n.message,
        time: n.created_at,
      });
    }
    for (const c of myCases) {
      for (const ev of c.status_events ?? []) {
        items.push({
          id: `e-${ev.id}`,
          title: `${c.case_code}: ${ev.to_status}`,
          meta: ev.note || ev.actor_role,
          time: ev.created_at,
        });
      }
    }
    return items
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
      .slice(0, 6);
  }, [notifications, myCases]);

  if (authLoading) {
    return (
      <div className="py-10">
        <DashboardSkeleton />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;

  const roleLabels = {
    family: lang === 'bn' ? 'পরিবার / সাহায্যকারী' : 'Family / Helper',
    supporter: lang === 'bn' ? 'সহায়তাকারী' : 'Supporter',
    school: lang === 'bn' ? 'স্কুল' : 'School',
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
          current_situation: currentSituation || null,
          daily_work_type: dailyWorkType || null,
          daily_work_hours: dailyWorkHours ? Number(dailyWorkHours) : null,
          workplace_name: workplaceName || null,
          family_situation: familySituation || null,
          reason_not_attending: reasonNotAttending || null,
          estimated_monthly_cost: estimatedMonthlyCost ? Number(estimatedMonthlyCost) : null,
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

  const navItems: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    {
      key: 'overview',
      label: lang === 'bn' ? 'একনজরে' : 'Overview',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      key: 'cases',
      label: lang === 'bn' ? 'সকল কেস' : 'Cases',
      icon: <FolderKanban className="w-4 h-4 shrink-0" />,
    },
    {
      key: 'apply',
      label: lang === 'bn' ? 'আবেদন/রিপোর্ট' : 'Apply/Report',
      icon: <FilePlus2 className="w-4 h-4 shrink-0" />,
    },
    {
      key: 'work',
      label: lang === 'bn' ? 'আমার কাজ' : 'My Work',
      icon: <Briefcase className="w-4 h-4 shrink-0" />,
    },
    {
      key: 'notifications',
      label:
        lang === 'bn'
          ? `নোটিফিকেশন${unreadCount ? ` (${unreadCount})` : ''}`
          : `Notifications${unreadCount ? ` (${unreadCount})` : ''}`,
      icon: <Bell className="w-4 h-4 shrink-0" />,
    },
    {
      key: 'admin' as TabKey,
      label: lang === 'bn' ? 'অ্যাডমিন' : 'Admin',
      icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
    },
  ];

  return (
    <div className="py-8 pb-24 md:pb-10 flex flex-col md:flex-row gap-6 items-start">
      {/* Desktop Left Sidebar (240px) */}
      <aside
        aria-label="Dashboard navigation"
        className="hidden md:flex flex-col w-60 shrink-0 p-3 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] sticky top-20 space-y-1"
      >
        {navItems.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => selectTab(item.key)}
            className={`touch-target w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[10px] text-sm font-medium text-left transition ${
              tab === item.key
                ? 'bg-primary text-white'
                : 'text-text hover:bg-soft hover:text-primary'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </aside>

      {/* Mobile Bottom Bar */}
      <nav
        aria-label="Dashboard mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card px-2 py-1.5 grid grid-cols-5 gap-1"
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

      {/* Main Panel */}
      <div className="flex-1 min-w-0 w-full space-y-6">
        {error && <ErrorState message={error} onRetry={loadData} />}

        {/* TAB: OVERVIEW */}
        {tab === 'overview' && (
          <>
            {loading ? (
              <DashboardSkeleton />
            ) : (
              <div className="space-y-6">
                {/* 1. Welcome row */}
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

                {/* 2. Four stat cards using real API data */}
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  <div className="p-5 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
                    <FolderKanban className="w-5 h-5 text-accent mb-3" />
                    <p className="text-3xl font-bold text-text">{allCases.length}</p>
                    <p className="text-xs text-muted mt-1">
                      {lang === 'bn' ? 'দৃশ্যমান কেস' : 'Visible cases'}
                    </p>
                  </div>
                  <div className="p-5 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
                    <Briefcase className="w-5 h-5 text-accent mb-3" />
                    <p className="text-3xl font-bold text-text">{myCases.length}</p>
                    <p className="text-xs text-muted mt-1">
                      {lang === 'bn' ? 'আমার কেস' : 'My cases'}
                    </p>
                  </div>
                  <div className="p-5 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
                    <ClipboardList className="w-5 h-5 text-accent mb-3" />
                    <p className="text-3xl font-bold text-text">
                      {user.role === 'family'
                        ? myCases.filter((c) => c.status === 'submitted').length
                        : queue.length}
                    </p>
                    <p className="text-xs text-muted mt-1">
                      {user.role === 'family'
                        ? lang === 'bn'
                          ? 'যাচাইয়ের অপেক্ষায়'
                          : 'Awaiting review'
                        : lang === 'bn'
                        ? 'যাচাই তালিকা'
                        : 'In review queue'}
                    </p>
                  </div>
                  <div className="p-5 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
                    <Bell className="w-5 h-5 text-accent mb-3" />
                    <p className="text-3xl font-bold text-text">{unreadCount}</p>
                    <p className="text-xs text-muted mt-1">
                      {lang === 'bn' ? 'অপঠিত নোটিফিকেশন' : 'Unread alerts'}
                    </p>
                  </div>
                </section>

                {/* 3. Two columns: Left wide (Needs your action) + Right narrow (Recent activity) */}
                <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
                    <h2 className="text-lg font-bold">
                      {lang === 'bn' ? 'আপনার পদক্ষেপ প্রয়োজন' : 'Needs your action'}
                    </h2>
                    {needsActionList.length === 0 ? (
                      <FriendlyEmpty
                        message={
                          lang === 'bn'
                            ? 'এই মুহূর্তে আপনার কোনো অপেক্ষমাণ কাজ নেই।'
                            : 'You are all caught up — no pending items right now.'
                        }
                        buttonLabel={lang === 'bn' ? 'সকল কেস দেখুন' : 'Explore cases'}
                        onAction={() => selectTab('cases')}
                      />
                    ) : (
                      <ul className="space-y-3">
                        {needsActionList.map(({ caseItem, nextLine }) => (
                          <li
                            key={caseItem.id}
                            className="p-4 rounded-2xl border border-border bg-bg flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-primary/40 transition"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2.5">
                                <span className="font-mono text-sm font-semibold text-primary">
                                  {caseItem.case_code}
                                </span>
                                <StatusBadge status={caseItem.status} />
                              </div>
                              <p className="text-xs text-muted">{nextLine}</p>
                            </div>
                            <Link
                              to={`/cases/${caseItem.case_code}`}
                              className="touch-target inline-flex items-center justify-center px-4 py-2 rounded-[10px] border border-primary text-primary text-xs font-medium hover:bg-soft transition shrink-0"
                            >
                              {lang === 'bn' ? 'খুলুন' : 'Open'}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-4">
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

                {/* 4. Case cards in a grid with status badge and funding progress bar */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold">
                      {lang === 'bn' ? 'সাম্প্রতিক কেস' : 'Active cases'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => selectTab('cases')}
                      className="text-sm font-medium text-primary underline"
                    >
                      {t.viewAllCases}
                    </button>
                  </div>
                  {activeCases.length === 0 ? (
                    <FriendlyEmpty
                      message={
                        lang === 'bn'
                          ? 'এখনো কোনো সক্রিয় কেস নেই।'
                          : 'No active cases available yet.'
                      }
                      buttonLabel={lang === 'bn' ? 'আবেদন করুন' : 'Apply for a child'}
                      onAction={() => selectTab('apply')}
                    />
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {activeCases.slice(0, 6).map((c) => (
                        <DashboardCaseCard key={c.id} item={c} />
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </>
        )}

        {/* TAB: CASES */}
        {tab === 'cases' && (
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
        {tab === 'apply' && (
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
              <form
                onSubmit={handleApplySubmit}
                className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-5 max-w-2xl"
              >
                <div className="flex gap-2 text-xs font-medium">
                  {[1, 2, 3].map((n) => (
                    <span
                      key={n}
                      className={`flex-1 text-center py-2 rounded-[10px] border ${
                        step === n
                          ? 'bg-primary text-white border-primary'
                          : 'bg-bg text-muted border-border'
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
                      className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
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
                        className="touch-target px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                      />
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value as 'boy' | 'girl' | 'other')}
                        className="touch-target px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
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
                        className="touch-target px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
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
                        className="touch-target px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      placeholder={lang === 'bn' ? 'অভিভাবকের ফোন *' : 'Guardian phone *'}
                      value={guardianPhone}
                      onChange={(e) => setGuardianPhone(e.target.value)}
                      className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                    />
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={hasBirthCert}
                        onChange={(e) => setHasBirthCert(e.target.checked)}
                        className="w-4 h-4 accent-primary"
                      />
                      <span>
                        {lang === 'bn'
                          ? 'জন্ম নিবন্ধন সনদ আছে'
                          : 'Has birth registration certificate'}
                      </span>
                    </label>
                    {hasBirthCert && (
                      <input
                        type="text"
                        required
                        placeholder={
                          lang === 'bn' ? 'জন্ম নিবন্ধন নম্বর' : 'Birth registration number'
                        }
                        value={birthRegNumber}
                        onChange={(e) => setBirthRegNumber(e.target.value)}
                        className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                      />
                    )}
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-3">
                    <input
                      type="text"
                      required
                      placeholder={
                        lang === 'bn' ? 'শ্রেণি (যেমন Class 3)' : 'Target Class (e.g. Class 3)'
                      }
                      value={targetClass}
                      onChange={(e) => setTargetClass(e.target.value)}
                      className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                    />
                    <select
                      value={primaryBarrier}
                      onChange={(e) => setPrimaryBarrier(e.target.value)}
                      className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                    >
                      {lookups?.barriers.map((b) => (
                        <option key={b.code} value={b.code}>
                          {lang === 'bn' ? b.label_bn : b.label_en}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder={lang === 'bn' ? 'বর্তমান অবস্থা' : 'Current situation'}
                      value={currentSituation}
                      onChange={(e) => setCurrentSituation(e.target.value)}
                      className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder={lang === 'bn' ? 'দৈনিক কাজের ধরন' : 'Daily work type (if any)'}
                        value={dailyWorkType}
                        onChange={(e) => setDailyWorkType(e.target.value)}
                        className="touch-target px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                      />
                      <input
                        type="number"
                        min={0}
                        max={18}
                        placeholder={lang === 'bn' ? 'কাজের ঘণ্টা/দিন' : 'Work hours / day'}
                        value={dailyWorkHours}
                        onChange={(e) => setDailyWorkHours(e.target.value)}
                        className="touch-target px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder={lang === 'bn' ? 'কর্মস্থলের নাম (গোপন থাকবে)' : 'Workplace name (kept private until approved)'}
                      value={workplaceName}
                      onChange={(e) => setWorkplaceName(e.target.value)}
                      className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                    />
                    <input
                      type="text"
                      placeholder={lang === 'bn' ? 'পারিবারিক অবস্থা' : 'Family situation'}
                      value={familySituation}
                      onChange={(e) => setFamilySituation(e.target.value)}
                      className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder={lang === 'bn' ? 'স্কুলে না যাওয়ার কারণ' : 'Reason for not attending'}
                        value={reasonNotAttending}
                        onChange={(e) => setReasonNotAttending(e.target.value)}
                        className="touch-target px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                      />
                      <input
                        type="number"
                        min={0}
                        placeholder={lang === 'bn' ? 'মাসিক আনুমানিক খরচ (৳)' : 'Est. monthly cost (BDT)'}
                        value={estimatedMonthlyCost}
                        onChange={(e) => setEstimatedMonthlyCost(e.target.value)}
                        className="touch-target px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                      />
                    </div>
                    <textarea
                      rows={3}
                      placeholder={
                        lang === 'bn'
                          ? 'সংক্ষিপ্ত বিবরণ (কোনো নাম, ঠিকানা বা ফোন লিখবেন না)'
                          : 'Background story (do NOT include name, address, phone, or school/workplace)'
                      }
                      value={story}
                      onChange={(e) => setStory(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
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
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary underline"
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
                          className="touch-target px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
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
                          className="touch-target px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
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
                            className="touch-target flex-1 px-3 py-2 rounded-[10px] border border-border bg-bg text-sm"
                          />
                          {needs.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setNeeds((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-2 text-[#8F2424]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    <p className="text-xs text-muted">
                      {districtLabel(district)} • {barrierLabel(primaryBarrier)} •{' '}
                      {needs
                        .map((n) => `${needLabel(n.need_type)} ৳${n.amount_required}`)
                        .join(', ')}
                    </p>
                  </div>
                )}

                <div className="flex justify-between pt-2">
                  {step > 1 ? (
                    <button
                      type="button"
                      onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}
                      className="touch-target px-4 py-2 rounded-[10px] border border-border bg-card text-sm"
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
                      className="touch-target px-5 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover transition"
                    >
                      {lang === 'bn' ? 'পরবর্তী' : 'Next'}
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={submitting}
                      className="touch-target inline-flex items-center gap-1.5 px-5 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-60 transition"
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
                  : user.role === 'supporter'
                  ? lang === 'bn'
                    ? 'আমার দায়িত্বপ্রাপ্ত কেস'
                    : 'My Responsible Cases'
                  : lang === 'bn'
                  ? 'সংযুক্ত শিক্ষার্থী (ভর্তি ও উপস্থিতি)'
                  : 'Linked Students (Admission & Attendance)'}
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

            {(user.role === 'supporter' || user.role === 'school') && (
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
                {notifications.map((n) => (
                  <li
                    key={n.id}
                    className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm shadow-[0_1px_3px_rgba(23,32,29,0.05)] ${
                      n.is_read
                        ? 'border-border bg-card text-muted'
                        : 'border-primary/30 bg-soft text-text'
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
                        className="touch-target px-3.5 py-1.5 rounded-[10px] border border-primary text-primary text-xs font-medium hover:bg-card transition shrink-0"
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
        {/* TAB: ADMIN */}
        {tab === 'admin' &&
          (user.role === 'admin' ? (
            <AdminConsole />
          ) : (
            <section className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-3">
              <h2 className="text-lg font-bold">Admin Console</h2>
              <p className="text-sm text-muted">
                You are currently signed in as <strong>{user.role}</strong>. Switch to the Admin account to view and manage the Admin section.
              </p>
              <button
                type="button"
                onClick={() => void demoLogin('admin')}
                className="touch-target px-5 py-2.5 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover transition"
              >
                Switch to Demo Admin
              </button>
            </section>
          ))}
      </div>
    </div>
  );
}
