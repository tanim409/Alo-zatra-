import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, Upload, Utensils } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatRefCode, getCaseDisplayLabel } from '../lib/caseLabel';
import { StatusBadge } from './StatusBadge';
import type {
  AttendanceRecord,
  CaseConfirmation,
  CaseItem,
  FoodPledge,
} from '../types';

export interface TrackBundle {
  confirmations: CaseConfirmation[];
  attendance: AttendanceRecord[];
  foodPledges: FoodPledge[];
}

export function SupporterTrackCard({
  item,
  bundle,
  onReload,
}: {
  item: CaseItem;
  bundle?: TrackBundle;
  onReload: () => Promise<void>;
}) {
  const { lang, districtLabel, barrierLabel } = useApp();
  const { user } = useAuth();
  const isBn = lang === 'bn';
  const titleLabel = getCaseDisplayLabel(item, user?.role, lang, districtLabel);

  const [confType, setConfType] = useState<'admission' | 'fees'>(
    item.status === 'accepted' ? 'admission' : 'fees'
  );
  const [schoolName, setSchoolName] = useState(item.school_name || '');
  const [confFile, setConfFile] = useState<File | null>(null);
  const [attMonth, setAttMonth] = useState('2026-12');
  const [daysOpen, setDaysOpen] = useState('20');
  const [daysPresent, setDaysPresent] = useState('18');
  const [attFile, setAttFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const steps: { key: string; label: string }[] = [
    { key: 'accepted', label: isBn ? 'দায়িত্ব অনুমোদিত' : 'Accepted' },
    { key: 'admitted', label: isBn ? 'ভর্তি সম্পন্ন' : 'Admitted' },
    { key: 'fees_paid', label: isBn ? 'ফি পরিশোধ' : 'Fees Paid' },
    { key: 'completed', label: isBn ? 'সম্পন্ন' : 'Completed' },
  ];
  const currentIdx = Math.max(
    0,
    steps.findIndex((s) => s.key === item.status)
  );

  const nextAction =
    item.status === 'accepted'
      ? isBn
        ? 'ভর্তির প্রমাণ ও স্কুলের নাম জমা দিন'
        : 'Upload school name and admission proof for admin approval'
      : item.status === 'admitted'
      ? isBn
        ? 'ফি রসিদ এবং মাসিক উপস্থিতির প্রমাণ জমা দিন'
        : 'Upload fee receipt and monthly attendance with proof'
      : item.status === 'fees_paid'
      ? isBn
        ? 'প্রতি মাসে উপস্থিতির প্রমাণ জমা দিন'
        : 'Submit monthly attendance with proof'
      : isBn
      ? 'সব ধাপ সম্পন্ন হয়েছে'
      : 'All stages completed';

  const confirmations = bundle?.confirmations ?? [];
  const attendance = bundle?.attendance ?? [];
  const foodPledges = bundle?.foodPledges ?? [];
  const hasLowAttendance = attendance.some(
    (a) => a.status === 'approved' && a.days_open > 0 && (a.days_present / a.days_open) * 100 < 75
  );

  const submitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confFile || !schoolName.trim()) {
      setErr(isBn ? 'স্কুলের নাম ও প্রমাণ ফাইল দিন।' : 'Enter school name and choose a proof file.');
      return;
    }
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('confirmation_type', confType);
      fd.append('school_name', schoolName.trim());
      fd.append('file', confFile);
      await apiFetch(`/cases/${item.case_code}/confirmations`, { method: 'POST', body: fd });
      setConfFile(null);
      setMsg(isBn ? 'প্রমাণ জমা হয়েছে (অ্যাডমিন যাচাইয়ের অপেক্ষায়)।' : 'Proof submitted for admin review.');
      await onReload();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const submitAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('month', attMonth);
      fd.append('days_open', daysOpen);
      fd.append('days_present', daysPresent);
      if (attFile) fd.append('file', attFile);
      await apiFetch(`/cases/${item.case_code}/attendance`, { method: 'POST', body: fd });
      setAttFile(null);
      setMsg(isBn ? 'উপস্থিতি জমা হয়েছে (অ্যাডমিন যাচাইয়ের অপেক্ষায়)।' : 'Attendance submitted for admin review.');
      await onReload();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Attendance submit failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="p-6 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to={`/cases/${item.case_code}`}
              className="text-base font-bold text-primary underline"
            >
              {titleLabel}
            </Link>
            <StatusBadge status={item.status} />
            {hasLowAttendance && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FDECEC] text-[#8F2424] text-xs font-semibold">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>{isBn ? 'কম উপস্থিতি (<৭৫%)' : 'Low attendance (<75%)'}</span>
              </span>
            )}
          </div>
          <p className="font-mono text-[11px] text-muted mt-0.5">
            {formatRefCode(item.case_code, lang)}
          </p>
          <p className="text-xs text-muted mt-1">
            {districtLabel(item.district)} • {item.target_class} • {barrierLabel(item.primary_barrier)}
          </p>
        </div>
        <Link
          to={`/cases/${item.case_code}`}
          className="touch-target px-3.5 py-2 rounded-[10px] border border-primary text-primary text-xs font-medium hover:bg-soft transition"
        >
          {isBn ? 'পূর্ণ বিবরণ' : 'Open full case'}
        </Link>
      </div>

      {/* Progress stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {steps.map((st, idx) => {
          const done = idx <= currentIdx;
          return (
            <div
              key={st.key}
              className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 ${
                done
                  ? 'bg-soft text-primary border-primary/30'
                  : 'bg-bg text-muted border-border'
              }`}
            >
              {done ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <Clock className="w-3.5 h-3.5 shrink-0" />}
              <span>{st.label}</span>
            </div>
          );
        })}
      </div>

      {/* Next action */}
      <div className="p-3 rounded-xl bg-soft/60 border border-primary/20 text-xs text-text">
        <strong>{isBn ? 'পরবর্তী কাজ:' : 'Next action:'}</strong> {nextAction}
      </div>

      {msg && <p className="text-xs text-primary font-medium">{msg}</p>}
      {err && <p className="text-xs text-[#8F2424] font-medium">{err}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 1. Admission & Fee proof upload */}
        <form onSubmit={submitProof} className="p-4 rounded-xl border border-border bg-bg space-y-2.5">
          <h3 className="text-xs font-bold flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5 text-primary" />
            <span>{isBn ? 'ভর্তি ও ফি প্রমাণ' : 'Admission & Fee Proof'}</span>
          </h3>
          <select
            value={confType}
            onChange={(e) => setConfType(e.target.value as 'admission' | 'fees')}
            className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-card text-xs"
          >
            <option value="admission">{isBn ? 'ভর্তির প্রমাণ' : 'Admission proof'}</option>
            <option value="fees">{isBn ? 'ফি রসিদ' : 'Fee receipt'}</option>
          </select>
          <input
            type="text"
            placeholder={isBn ? 'স্কুলের নাম' : 'School name'}
            value={schoolName}
            onChange={(e) => setSchoolName(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-card text-xs"
          />
          <input
            type="file"
            accept=".pdf,image/*"
            onChange={(e) => setConfFile(e.target.files?.[0] ?? null)}
            className="w-full text-[11px]"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary-hover disabled:opacity-50"
          >
            {isBn ? 'প্রমাণ জমা দিন' : 'Submit proof'}
          </button>
          {confirmations.length > 0 && (
            <ul className="space-y-1 pt-1">
              {confirmations.slice(0, 3).map((c) => (
                <li key={c.id} className="text-[11px] text-muted flex justify-between">
                  <span className="capitalize">{c.confirmation_type}: {c.school_name}</span>
                  <span className="font-semibold capitalize">{c.status}</span>
                </li>
              ))}
            </ul>
          )}
        </form>

        {/* 2. Monthly attendance */}
        <form onSubmit={submitAttendance} className="p-4 rounded-xl border border-border bg-bg space-y-2.5">
          <h3 className="text-xs font-bold">
            {isBn ? 'মাসিক উপস্থিতি' : 'Monthly Attendance'}
          </h3>
          <div className="grid grid-cols-3 gap-1.5">
            <input
              type="text"
              value={attMonth}
              onChange={(e) => setAttMonth(e.target.value)}
              placeholder="YYYY-MM"
              className="px-2 py-1.5 rounded-lg border border-border bg-card text-xs"
            />
            <input
              type="number"
              min={1}
              max={31}
              value={daysOpen}
              onChange={(e) => setDaysOpen(e.target.value)}
              placeholder="Open"
              className="px-2 py-1.5 rounded-lg border border-border bg-card text-xs"
            />
            <input
              type="number"
              min={0}
              max={31}
              value={daysPresent}
              onChange={(e) => setDaysPresent(e.target.value)}
              placeholder="Present"
              className="px-2 py-1.5 rounded-lg border border-border bg-card text-xs"
            />
          </div>
          <input
            type="file"
            accept=".pdf,image/*"
            onChange={(e) => setAttFile(e.target.files?.[0] ?? null)}
            className="w-full text-[11px]"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full px-3 py-1.5 rounded-lg border border-primary text-primary text-xs font-medium hover:bg-soft disabled:opacity-50"
          >
            {isBn ? 'উপস্থিতি জমা দিন' : 'Submit attendance'}
          </button>
          {attendance.length > 0 && (
            <ul className="space-y-1 pt-1">
              {attendance.slice(0, 3).map((a) => {
                const pct = a.days_open > 0 ? Math.round((a.days_present / a.days_open) * 100) : 0;
                return (
                  <li key={a.id} className="text-[11px] flex justify-between">
                    <span>{a.month}: {a.days_present}/{a.days_open} ({pct}%)</span>
                    <span className={pct < 75 ? 'text-[#8F2424] font-semibold' : 'text-primary font-semibold'}>
                      {a.status}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </form>

        {/* 3. Food delivery status & history */}
        <div className="p-4 rounded-xl border border-border bg-bg space-y-2.5">
          <h3 className="text-xs font-bold flex items-center gap-1.5">
            <Utensils className="w-3.5 h-3.5 text-accent" />
            <span>{isBn ? 'খাবার সরবরাহের অবস্থা' : 'Food Delivery Status'}</span>
          </h3>
          {foodPledges.length === 0 ? (
            <p className="text-[11px] text-muted">
              {isBn ? 'কোনো মাসিক খাদ্য সহায়তা নেই।' : 'No monthly food support pledge yet.'}
            </p>
          ) : (
            foodPledges.map((fp) => {
              const deliveredCount = fp.deliveries.filter((d) => d.status === 'delivered').length;
              return (
                <div key={fp.id} className="space-y-1.5 text-[11px]">
                  <p className="font-medium text-text">{fp.items_description}</p>
                  <p className="text-muted">
                    {deliveredCount} of {fp.months_count} months delivered
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {fp.deliveries.map((d) => (
                      <span
                        key={d.id}
                        className={`px-2 py-0.5 rounded-full ${
                          d.status === 'delivered'
                            ? 'bg-soft text-primary'
                            : 'bg-card border border-border text-muted'
                        }`}
                      >
                        {d.month_label}: {d.status}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </article>
  );
}
