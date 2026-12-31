import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  School,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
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

function getCurrentMonthStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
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

  // Collapsed by default; expands on click
  const [expanded, setExpanded] = useState(false);

  // Empty inputs with no prefilled values
  const [schoolName, setSchoolName] = useState('');
  const [confFile, setConfFile] = useState<File | null>(null);
  const [confFileErr, setConfFileErr] = useState<string | null>(null);
  const confInputRef = useRef<HTMLInputElement | null>(null);
  const [attMonth, setAttMonth] = useState('');
  const [daysOpen, setDaysOpen] = useState('');
  const [daysPresent, setDaysPresent] = useState('');
  const [attFile, setAttFile] = useState<File | null>(null);
  const [attFileErr, setAttFileErr] = useState<string | null>(null);
  const attInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
  const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  const ALLOWED_EXT_RE = /\.(pdf|jpe?g|png|webp)$/i;

  const validatePickedFile = (file: File): string | null => {
    const typeOk = ALLOWED_TYPES.includes(file.type) || ALLOWED_EXT_RE.test(file.name);
    if (!typeOk) {
      return isBn
        ? 'শুধু JPG, PNG, WEBP অথবা PDF ফাইল দেওয়া যাবে।'
        : 'Only JPG, PNG, WEBP, or PDF files are allowed.';
    }
    if (file.size > MAX_FILE_BYTES) {
      return isBn
        ? 'ফাইলের আকার সর্বোচ্চ ৫ MB হতে পারবে।'
        : 'File size must be 5 MB or less.';
    }
    return null;
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleConfFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;
    const validationErr = validatePickedFile(file);
    if (validationErr) {
      setConfFileErr(validationErr);
      setConfFile(null);
      e.target.value = '';
      return;
    }
    setConfFileErr(null);
    setConfFile(file);
  };

  const clearConfFile = () => {
    setConfFile(null);
    setConfFileErr(null);
    if (confInputRef.current) confInputRef.current.value = '';
  };

  const handleAttFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;
    const validationErr = validatePickedFile(file);
    if (validationErr) {
      setAttFileErr(validationErr);
      setAttFile(null);
      e.target.value = '';
      return;
    }
    setAttFileErr(null);
    setAttFile(file);
  };

  const clearAttFile = () => {
    setAttFile(null);
    setAttFileErr(null);
    if (attInputRef.current) attInputRef.current.value = '';
  };

  const confirmations = bundle?.confirmations ?? [];
  const attendance = bundle?.attendance ?? [];
  const foodPledges = bundle?.foodPledges ?? [];

  // Show school name ONLY from an approved proof
  const approvedAdmission = useMemo(
    () =>
      confirmations.find(
        (c) =>
          c.confirmation_type === 'admission' &&
          c.status === 'approved' &&
          Boolean(c.school_name?.trim())
      ) ??
      confirmations.find(
        (c) => c.status === 'approved' && Boolean(c.school_name?.trim())
      ) ??
      null,
    [confirmations]
  );
  const approvedSchoolName = approvedAdmission?.school_name?.trim() || null;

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
        : 'Upload school name and admission proof'
      : item.status === 'admitted'
      ? isBn
        ? 'ফি রসিদ এবং মাসিক উপস্থিতি জমা দিন'
        : 'Upload fee receipt and monthly attendance'
      : item.status === 'fees_paid'
      ? isBn
        ? 'মাসিক উপস্থিতির প্রমাণ জমা দিন'
        : 'Submit monthly attendance with proof'
      : isBn
      ? 'সব ধাপ সম্পন্ন হয়েছে'
      : 'All stages completed';

  const hasLowAttendance = attendance.some(
    (a) =>
      a.status === 'approved' &&
      a.days_open > 0 &&
      (a.days_present / a.days_open) * 100 < 75
  );

  // Proof type strictly follows the current step
  const proofType: 'admission' | 'fee_receipt' | null =
    item.status === 'accepted'
      ? 'admission'
      : item.status === 'admitted'
      ? 'fee_receipt'
      : null;

  const showAttendanceForm =
    item.status === 'admitted' || item.status === 'fees_paid';

  // Validation: proof form
  const isProofValid = Boolean(proofType && schoolName.trim().length > 0 && confFile);

  // Validation: attendance form (no future month, no duplicate month, present <= open)
  const existingMonths = useMemo(
    () =>
      new Set(
        attendance
          .filter((a) => a.status !== 'rejected')
          .map((a) => a.month.trim())
      ),
    [attendance]
  );

  const currentMonth = getCurrentMonthStr();
  const monthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;
  const trimmedMonth = attMonth.trim();
  const openNum = daysOpen === '' ? NaN : Number(daysOpen);
  const presentNum = daysPresent === '' ? NaN : Number(daysPresent);

  const attendanceValidationError = useMemo(() => {
    if (!trimmedMonth && !daysOpen && !daysPresent) return null;
    if (trimmedMonth && !monthRegex.test(trimmedMonth)) {
      return isBn ? 'মাস YYYY-MM ফরম্যাটে লিখুন।' : 'Enter month as YYYY-MM.';
    }
    if (trimmedMonth && monthRegex.test(trimmedMonth) && trimmedMonth > currentMonth) {
      return isBn ? 'ভবিষ্যতের মাসের উপস্থিতি দেওয়া যাবে না।' : 'Future months are not allowed.';
    }
    if (trimmedMonth && existingMonths.has(trimmedMonth)) {
      return isBn ? 'এই মাসের উপস্থিতি আগেই জমা দেওয়া হয়েছে।' : 'Attendance for this month already exists.';
    }
    if (daysOpen !== '' && (!Number.isInteger(openNum) || openNum < 1 || openNum > 31)) {
      return isBn ? 'মোট কার্যদিবস ১ থেকে ৩১ এর মধ্যে হতে হবে।' : 'Open days must be 1–31.';
    }
    if (daysPresent !== '' && (!Number.isInteger(presentNum) || presentNum < 0 || presentNum > 31)) {
      return isBn ? 'উপস্থিত দিন ০ থেকে ৩১ এর মধ্যে হতে হবে।' : 'Present days must be 0–31.';
    }
    if (Number.isInteger(openNum) && Number.isInteger(presentNum) && presentNum > openNum) {
      return isBn ? 'উপস্থিত দিন মোট কার্যদিবসের বেশি হতে পারবে না।' : 'Present days cannot exceed open days.';
    }
    return null;
  }, [trimmedMonth, daysOpen, daysPresent, openNum, presentNum, currentMonth, existingMonths, isBn]);

  const isAttendanceValid = Boolean(
    monthRegex.test(trimmedMonth) &&
      trimmedMonth <= currentMonth &&
      !existingMonths.has(trimmedMonth) &&
      Number.isInteger(openNum) &&
      openNum >= 1 &&
      openNum <= 31 &&
      Number.isInteger(presentNum) &&
      presentNum >= 0 &&
      presentNum <= openNum
  );

  const submitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofType || !isProofValid || !confFile) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('confirmation_type', proofType);
      fd.append('school_name', schoolName.trim());
      fd.append('file', confFile);
      await apiFetch(`/cases/${item.case_code}/confirmations`, {
        method: 'POST',
        body: fd,
      });
      setSchoolName('');
      setConfFile(null);
      setMsg(
        isBn
          ? 'প্রমাণ জমা হয়েছে (অ্যাডমিন যাচাইয়ের অপেক্ষায়)।'
          : 'Proof submitted for admin review.'
      );
      await onReload();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const submitAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAttendanceValid) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('month', trimmedMonth);
      fd.append('days_open', String(openNum));
      fd.append('days_present', String(presentNum));
      if (attFile) fd.append('file', attFile);
      await apiFetch(`/cases/${item.case_code}/attendance`, {
        method: 'POST',
        body: fd,
      });
      setAttMonth('');
      setDaysOpen('');
      setDaysPresent('');
      setAttFile(null);
      setMsg(
        isBn
          ? 'উপস্থিতি জমা হয়েছে (অ্যাডমিন যাচাইয়ের অপেক্ষায়)।'
          : 'Attendance submitted for admin review.'
      );
      await onReload();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Attendance submit failed');
    } finally {
      setBusy(false);
    }
  };

  const attendanceStatusLabel = (status: string) => {
    if (status === 'approved') return isBn ? 'যাচাই হয়েছে' : 'Verified';
    if (status === 'rejected') return isBn ? 'প্রত্যাখ্যাত' : 'Rejected';
    return isBn ? 'অপেক্ষমাণ' : 'Pending';
  };

  const confirmationStatusLabel = (status: string) => {
    if (status === 'approved') return isBn ? 'যাচাই হয়েছে' : 'Approved';
    if (status === 'rejected') return isBn ? 'প্রত্যাখ্যাত' : 'Rejected';
    return isBn ? 'অপেক্ষমাণ' : 'Pending';
  };

  const confirmationTypeLabel = (t: string) => {
    if (t === 'admission') return isBn ? 'ভর্তির প্রমাণ' : 'Admission proof';
    return isBn ? 'ফি রসিদ' : 'Fee receipt';
  };

  const isCompleted = item.status === 'completed';

  return (
    <article className="rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] overflow-hidden">
      {/* Collapsed Summary Header — click to expand/collapse */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full p-5 text-left hover:bg-soft/30 transition flex flex-wrap items-center justify-between gap-3 cursor-pointer"
      >
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-base font-bold text-text">{titleLabel}</span>
            <StatusBadge status={item.status} />
            {hasLowAttendance && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FDECEC] text-[#8F2424] text-xs font-semibold">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>{isBn ? 'কম উপস্থিতি' : 'Low attendance'}</span>
              </span>
            )}
          </div>
          <p className="text-xs text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="inline-flex items-center gap-1">
              <School className="w-3.5 h-3.5 text-primary shrink-0" />
              <span>
                {approvedSchoolName || (isBn ? 'এখনো ভর্তি হয়নি' : 'Not admitted yet')}
              </span>
            </span>
            <span>•</span>
            <span>
              <strong>{isBn ? 'পরবর্তী কাজ:' : 'Next:'}</strong> {nextAction}
            </span>
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary shrink-0">
          <span>
            {expanded
              ? isBn
                ? 'বন্ধ করুন'
                : 'Hide'
              : isBn
              ? 'বিস্তারিত'
              : 'Open'}
          </span>
          {expanded ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </span>
      </button>

      {/* Expanded Details */}
      {expanded && (
        <div className="px-5 pb-6 pt-2 border-t border-border space-y-5">
          {/* Meta row + link */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-muted space-y-0.5">
              <p className="font-mono text-[11px]">{formatRefCode(item.case_code, lang)}</p>
              <p>
                {districtLabel(item.district)} • {item.target_class} •{' '}
                {barrierLabel(item.primary_barrier)}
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
                  {done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{st.label}</span>
                </div>
              );
            })}
          </div>

          {msg && <p className="text-xs text-primary font-medium">{msg}</p>}
          {err && <p className="text-xs text-[#8F2424] font-medium">{err}</p>}

          {/* Current-step form ONLY (Completed = read-only) */}
          {!isCompleted && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {proofType && (
                <form
                  onSubmit={submitProof}
                  className="p-4 rounded-xl border border-border bg-bg space-y-2.5"
                >
                  <h3 className="text-xs font-bold flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-primary" />
                    <span>
                      {proofType === 'admission'
                        ? isBn
                          ? 'ভর্তির প্রমাণ জমা দিন'
                          : 'Upload Admission Proof'
                        : isBn
                        ? 'ফি রসিদ জমা দিন'
                        : 'Upload Fee Receipt'}
                    </span>
                  </h3>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-muted">
                      {isBn ? 'স্কুলের নাম' : 'School name'}
                    </label>
                    <input
                      type="text"
                      placeholder={
                        isBn
                          ? 'যেমন: মিরপুর মডেল সরকারি প্রাথমিক বিদ্যালয়'
                          : 'e.g. Mirpur Model Govt. Primary School'
                      }
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-border bg-card text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-medium text-muted">
                      {proofType === 'admission'
                        ? isBn
                          ? 'ভর্তির রসিদ / প্রমাণ ফাইল'
                          : 'Admission proof file'
                        : isBn
                        ? 'ফি রসিদ / প্রমাণ ফাইল'
                        : 'Fee receipt file'}
                    </label>
                    <input
                      ref={confInputRef}
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      onChange={handleConfFileChange}
                      className="sr-only"
                    />
                    {!confFile ? (
                      <div className="rounded-xl border-2 border-dashed border-primary/35 bg-card p-5 text-center space-y-3 hover:border-primary/60 transition">
                        <div className="mx-auto w-10 h-10 rounded-full bg-soft flex items-center justify-center">
                          <Upload className="w-5 h-5 text-primary" />
                        </div>
                        <p className="text-sm font-semibold text-text">
                          {proofType === 'admission'
                            ? isBn
                              ? 'ভর্তির রসিদের ছবি বা PDF দিন'
                              : 'Upload admission receipt photo or PDF'
                            : isBn
                            ? 'ফি রসিদের ছবি বা PDF দিন'
                            : 'Upload fee receipt photo or PDF'}
                        </p>
                        <button
                          type="button"
                          onClick={() => confInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] border border-primary bg-soft text-primary text-xs font-semibold hover:bg-primary hover:text-white transition cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{isBn ? 'ফাইল বাছুন' : 'Choose file'}</span>
                        </button>
                        <p className="text-[11px] text-muted">
                          {isBn
                            ? 'অনুমোদিত: JPG, PNG, WEBP, PDF • সর্বোচ্চ ৫ MB'
                            : 'Allowed: JPG, PNG, WEBP, PDF • Max 5 MB'}
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-primary/30 bg-soft/50 px-3.5 py-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-primary shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-text truncate">
                              {confFile.name}
                            </p>
                            <p className="text-[11px] text-muted">
                              {formatFileSize(confFile.size)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={clearConfFile}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-card text-[11px] font-medium text-[#8F2424] hover:bg-[#FDECEC] transition shrink-0 cursor-pointer"
                          aria-label={isBn ? 'ফাইল মুছে ফেলুন' : 'Remove file'}
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>{isBn ? 'মুছুন' : 'Remove'}</span>
                        </button>
                      </div>
                    )}
                    {confFileErr && (
                      <p className="text-[11px] text-[#8F2424] font-medium">{confFileErr}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <button
                      type="submit"
                      disabled={busy || !isProofValid}
                      className="w-full px-3 py-2.5 rounded-[10px] bg-primary text-white text-xs font-semibold hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed transition"
                    >
                      {proofType === 'admission'
                        ? isBn
                          ? 'ভর্তির প্রমাণ জমা দিন'
                          : 'Submit admission proof'
                        : isBn
                        ? 'ফি রসিদ জমা দিন'
                        : 'Submit fee receipt'}
                    </button>
                    {!isProofValid && (
                      <p className="text-[11px] text-muted text-center">
                        {isBn
                          ? 'স্কুলের নাম ও ফাইল দিলে জমা দিতে পারবেন'
                          : 'Enter the school name and choose a file to submit'}
                      </p>
                    )}
                  </div>
                </form>
              )}

              {showAttendanceForm && (
                <form
                  onSubmit={submitAttendance}
                  className="p-4 rounded-xl border border-border bg-bg space-y-2.5"
                >
                  <h3 className="text-xs font-bold">
                    {isBn ? 'মাসিক উপস্থিতি জমা দিন' : 'Submit Monthly Attendance'}
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-muted">
                        {isBn ? 'মাস' : 'Month'}
                      </label>
                      <input
                        type="text"
                        value={attMonth}
                        onChange={(e) => setAttMonth(e.target.value)}
                        placeholder="YYYY-MM"
                        className="w-full px-2 py-2 rounded-lg border border-border bg-card text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-muted">
                        {isBn ? 'কার্যদিবস' : 'Open days'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={daysOpen}
                        onChange={(e) => setDaysOpen(e.target.value)}
                        placeholder={isBn ? 'যেমন: 22' : 'e.g. 22'}
                        className="w-full px-2 py-2 rounded-lg border border-border bg-card text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-muted">
                        {isBn ? 'উপস্থিত' : 'Present'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={31}
                        value={daysPresent}
                        onChange={(e) => setDaysPresent(e.target.value)}
                        placeholder={isBn ? 'যেমন: 20' : 'e.g. 20'}
                        className="w-full px-2 py-2 rounded-lg border border-border bg-card text-xs"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-medium text-muted">
                      {isBn ? 'উপস্থিতির প্রমাণ (ঐচ্ছিক)' : 'Attendance proof (optional)'}
                    </label>
                    <input
                      ref={attInputRef}
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      onChange={handleAttFileChange}
                      className="sr-only"
                    />
                    {!attFile ? (
                      <div className="rounded-xl border-2 border-dashed border-border bg-card p-4 text-center space-y-2 hover:border-primary/50 transition">
                        <button
                          type="button"
                          onClick={() => attInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] border border-primary bg-soft text-primary text-xs font-semibold hover:bg-primary hover:text-white transition cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{isBn ? 'ফাইল বাছুন' : 'Choose file'}</span>
                        </button>
                        <p className="text-[11px] text-muted">
                          {isBn
                            ? 'অনুমোদিত: JPG, PNG, WEBP, PDF • সর্বোচ্চ ৫ MB'
                            : 'Allowed: JPG, PNG, WEBP, PDF • Max 5 MB'}
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-primary/30 bg-soft/50 px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-primary shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-text truncate">
                              {attFile.name}
                            </p>
                            <p className="text-[11px] text-muted">
                              {formatFileSize(attFile.size)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={clearAttFile}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border bg-card text-[11px] font-medium text-[#8F2424] hover:bg-[#FDECEC] transition shrink-0 cursor-pointer"
                          aria-label={isBn ? 'ফাইল মুছে ফেলুন' : 'Remove file'}
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>{isBn ? 'মুছুন' : 'Remove'}</span>
                        </button>
                      </div>
                    )}
                    {attFileErr && (
                      <p className="text-[11px] text-[#8F2424] font-medium">{attFileErr}</p>
                    )}
                  </div>
                  {attendanceValidationError && (
                    <p className="text-[11px] text-[#8F2424] font-medium">
                      {attendanceValidationError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={busy || !isAttendanceValid}
                    className="w-full px-3 py-2 rounded-lg border border-primary text-primary text-xs font-medium hover:bg-soft disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isBn ? 'উপস্থিতি জমা দিন' : 'Submit attendance'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Read-only History: Proofs & Attendance */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Proof history */}
            <div className="p-4 rounded-xl border border-border bg-card space-y-2">
              <h4 className="text-xs font-bold text-text">
                {isBn ? 'প্রমাণপত্রের ইতিহাস' : 'Proof History'}
              </h4>
              {confirmations.length === 0 ? (
                <p className="text-[11px] text-muted">
                  {isBn ? 'এখনো কোনো প্রমাণ জমা হয়নি।' : 'No proofs submitted yet.'}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {confirmations.map((c) => (
                    <li
                      key={c.id}
                      className="text-[11px] flex items-center justify-between gap-2 py-1 border-b border-border/60 last:border-0"
                    >
                      <span className="text-text truncate">
                        {confirmationTypeLabel(c.confirmation_type)}
                        {c.school_name ? `: ${c.school_name}` : ''}
                      </span>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full font-semibold ${
                          c.status === 'approved'
                            ? 'bg-soft text-primary'
                            : c.status === 'rejected'
                            ? 'bg-[#FDECEC] text-[#8F2424]'
                            : 'bg-bg border border-border text-muted'
                        }`}
                      >
                        {confirmationStatusLabel(c.status)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Attendance history */}
            <div className="p-4 rounded-xl border border-border bg-card space-y-2">
              <h4 className="text-xs font-bold text-text">
                {isBn ? 'উপস্থিতির ইতিহাস' : 'Attendance History'}
              </h4>
              {attendance.length === 0 ? (
                <p className="text-[11px] text-muted">
                  {isBn ? 'এখনো কোনো উপস্থিতি জমা হয়নি।' : 'No attendance records yet.'}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {attendance.map((a) => {
                    const pct =
                      a.days_open > 0
                        ? Math.round((a.days_present / a.days_open) * 100)
                        : 0;
                    const isLow = pct < 75;
                    return (
                      <li
                        key={a.id}
                        className="text-[11px] flex flex-wrap items-center justify-between gap-2 py-1 border-b border-border/60 last:border-0"
                      >
                        <span className="text-text font-medium">
                          {a.month}: {a.days_present}/{a.days_open} ({pct}%)
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${
                              a.status === 'approved'
                                ? 'bg-soft text-primary'
                                : a.status === 'rejected'
                                ? 'bg-[#FDECEC] text-[#8F2424]'
                                : 'bg-bg border border-border text-muted'
                            }`}
                          >
                            {attendanceStatusLabel(a.status)}
                          </span>
                          {isLow && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FDECEC] text-[#8F2424] font-semibold">
                              {isBn ? 'কম উপস্থিতি' : 'Low attendance'}
                            </span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Food delivery status — hidden completely when there is no pledge */}
          {foodPledges.length > 0 && (
            <div className="p-4 rounded-xl border border-border bg-bg space-y-2.5">
              <h3 className="text-xs font-bold flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-accent" />
                <span>{isBn ? 'খাবার সরবরাহের অবস্থা' : 'Food Delivery Status'}</span>
              </h3>
              {foodPledges.map((fp) => {
                const deliveredCount = fp.deliveries.filter(
                  (d) => d.status === 'delivered'
                ).length;
                return (
                  <div key={fp.id} className="space-y-1.5 text-[11px]">
                    <p className="font-medium text-text">{fp.items_description}</p>
                    <p className="text-muted">
                      {isBn
                        ? `${fp.months_count} মাসের মধ্যে ${deliveredCount} মাস সরবরাহ সম্পন্ন`
                        : `${deliveredCount} of ${fp.months_count} months delivered`}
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
                          {d.month_label}:{' '}
                          {d.status === 'delivered'
                            ? isBn
                              ? 'সরবরাহ হয়েছে'
                              : 'delivered'
                            : isBn
                            ? 'বাকি'
                            : 'pending'}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
