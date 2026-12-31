import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Loader2, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import type { CaseItem } from '../types';

export function EasyApplyForm({ onSuccess }: { onSuccess?: () => void }) {
  const { lang, lookups, districtLabel, barrierLabel, needLabel } = useApp();
  const isBn = lang === 'bn';

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [submittedCase, setSubmittedCase] = useState<CaseItem | null>(null);

  // Step 1: Child
  const [childName, setChildName] = useState('');
  const [nickname, setNickname] = useState('');
  const [age, setAge] = useState('9');
  const [gender, setGender] = useState<'boy' | 'girl' | 'other'>('boy');
  const [hasBirthCert, setHasBirthCert] = useState(false);
  const [birthRegNumber, setBirthRegNumber] = useState('');

  // Step 2: Location & Guardian
  const [district, setDistrict] = useState('dhaka');
  const [upazila, setUpazila] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');

  // Step 3: School & Situation
  const [targetClass, setTargetClass] = useState('Class 3');
  const [primaryBarrier, setPrimaryBarrier] = useState('cost');
  const [dailyWorkType, setDailyWorkType] = useState('None');
  const [familySituation, setFamilySituation] = useState('Low-income household');
  const [currentSituation, setCurrentSituation] = useState('');
  const [story, setStory] = useState('');

  // Step 4: Needs (no amounts asked from family) & Review
  const [selectedNeeds, setSelectedNeeds] = useState<string[]>(['books']);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const speak = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = isBn ? 'bn-BD' : 'en-US';
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  };

  const stepSpeechText = (s: 1 | 2 | 3 | 4) => {
    if (s === 1) {
      return isBn
        ? 'ধাপ ১: শিশুর নাম, বয়স, ছেলে না মেয়ে এবং জন্ম নিবন্ধন সনদ আছে কিনা লিখুন।'
        : 'Step 1: Enter the child name, age, gender, and whether they have a birth certificate.';
    }
    if (s === 2) {
      return isBn
        ? 'ধাপ ২: জেলা, এলাকা বা উপজেলা এবং অভিভাবকের মোবাইল নম্বর লিখুন।'
        : 'Step 2: Select district, enter area or upazila, and guardian phone number.';
    }
    if (s === 3) {
      return isBn
        ? 'ধাপ ৩: কোন শ্রেণিতে পড়বে, স্কুলে না যাওয়ার কারণ, কাজ এবং পরিবারের অবস্থা বাছাই করুন।'
        : 'Step 3: Choose target class, main reason for not attending, daily work, and family situation.';
    }
    return isBn
      ? 'ধাপ ৪: শিশুর কী কী প্রয়োজন তা বাছাই করুন এবং সব তথ্য দেখে জমা দিন।'
      : 'Step 4: Select what the child needs, review your answers, and submit.';
  };

  const validateStep = (s: 1 | 2 | 3 | 4): boolean => {
    const errs: Record<string, string> = {};
    if (s === 1) {
      if (childName.trim().length < 2) {
        errs.childName = isBn
          ? 'শিশুর নাম কমপক্ষে ২ অক্ষরের হতে হবে।'
          : 'Please enter the child’s name (at least 2 letters).';
      }
      const ageNum = Number(age);
      if (Number.isNaN(ageNum) || ageNum < 3 || ageNum > 18) {
        errs.age = isBn
          ? 'বয়স ৩ থেকে ১৮ বছরের মধ্যে হতে হবে।'
          : 'Age must be between 3 and 18 years.';
      }
      if (hasBirthCert && birthRegNumber.trim().length < 4) {
        errs.birthRegNumber = isBn
          ? 'জন্ম নিবন্ধন নম্বর কমপক্ষে ৪ সংখ্যার হতে হবে।'
          : 'Please enter at least 4 characters of the birth registration number.';
      }
    } else if (s === 2) {
      if (!district) {
        errs.district = isBn ? 'অনুগ্রহ করে একটি জেলা বাছাই করুন।' : 'Please select a district.';
      }
      if (upazila.trim().length < 1) {
        errs.upazila = isBn
          ? 'এলাকা বা উপজেলার নাম লিখুন।'
          : 'Please enter the area or upazila name.';
      }
      if (guardianPhone.trim().length < 6) {
        errs.guardianPhone = isBn
          ? 'সঠিক মোবাইল নম্বর লিখুন (কমপক্ষে ৬ সংখ্যা)।'
          : 'Please enter a valid phone number (at least 6 digits).';
      }
    } else if (s === 4) {
      if (selectedNeeds.length === 0) {
        errs.needs = isBn
          ? 'কমপক্ষে একটি প্রয়োজন বাছাই করুন।'
          : 'Please select at least one need.';
      }
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = () => {
    setServerError(null);
    if (validateStep(step)) {
      setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s));
    }
  };

  const toggleNeed = (code: string) => {
    setSelectedNeeds((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]
    );
  };

  const submitForm = async () => {
    if (step !== 4) return;
    setServerError(null);
    if (!validateStep(4)) return;
    setSubmitting(true);
    try {
      const created = await apiFetch<CaseItem>('/cases', {
        method: 'POST',
        body: JSON.stringify({
          child_name: childName.trim(),
          nickname: nickname.trim() || null,
          age: Number(age),
          gender,
          district,
          upazila: upazila.trim(),
          guardian_phone: guardianPhone.trim(),
          target_class: targetClass,
          primary_barrier: primaryBarrier,
          barriers: [primaryBarrier],
          daily_work_type: dailyWorkType,
          family_situation: familySituation,
          current_situation: currentSituation.trim() || null,
          story: story.trim() || null,
          has_birth_certificate: hasBirthCert,
          birth_reg_number: hasBirthCert ? birthRegNumber.trim() : null,
          // Do not ask for amounts from the family; server uses default item costs from DB
          needs: selectedNeeds.map((code) => ({ need_type: code })),
        }),
      });
      setSubmittedCase(created);
      onSuccess?.();
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.toLowerCase().includes('birth registration')) {
        setServerError(
          isBn
            ? 'এই জন্ম নিবন্ধন নম্বর দিয়ে আগে থেকেই একটি সক্রিয় আবেদন রয়েছে।'
            : 'An active case with this birth registration number already exists.'
        );
      } else {
        setServerError(
          isBn
            ? 'আবেদন জমা দিতে সমস্যা হয়েছে। অনুগ্রহ করে তথ্যগুলো আবার দেখুন।'
            : raw || 'Could not submit application. Please check your entries.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setSubmittedCase(null);
    setStep(1);
    setChildName('');
    setAge('9');
    setGender('boy');
    setHasBirthCert(false);
    setBirthRegNumber('');
    setUpazila('');
    setGuardianPhone('');
    setCurrentSituation('');
    setStory('');
    setSelectedNeeds(['books']);
    setFieldErrors({});
    setServerError(null);
  };

  // Large success screen after submit
  if (submittedCase) {
    return (
      <div className="max-w-2xl p-8 rounded-2xl border border-primary/40 bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] text-center space-y-5">
        <div className="w-14 h-14 rounded-full bg-soft text-primary mx-auto flex items-center justify-center">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-text">
          {isBn ? 'আবেদন সফলভাবে জমা হয়েছে!' : 'Application Submitted Successfully!'}
        </h2>
        <div className="p-4 rounded-2xl bg-soft border border-border inline-block">
          <p className="text-xs text-muted mb-1">
            {isBn ? 'আপনার কেস নম্বর' : 'Your Case Code'}
          </p>
          <p className="text-2xl font-mono font-bold text-primary">{submittedCase.case_code}</p>
        </div>
        <p className="text-sm text-muted max-w-md mx-auto">
          {isBn
            ? 'পরবর্তী ধাপ: একটি স্কুল বা যাচাইকৃত সংস্থা আপনার আবেদনটি যাচাই করবে। যাচাই হলে আপনি নোটিফিকেশন পাবেন।'
            : 'Next step: A verified school or organisation will review your application. You will receive a notification once verified.'}
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            to={`/cases/${submittedCase.case_code}`}
            className="touch-target px-6 py-3 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover transition inline-flex items-center"
          >
            {isBn ? 'কেস দেখুন' : 'View Case'}
          </Link>
          <button
            type="button"
            onClick={resetForm}
            className="touch-target px-5 py-3 rounded-[10px] border border-primary text-primary text-sm font-medium hover:bg-soft transition"
          >
            {isBn ? 'আরেকটি আবেদন করুন' : 'Apply for another child'}
          </button>
        </div>
      </div>
    );
  }

  const classOptions = ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8'];
  const workOptions = isBn
    ? [
        { val: 'None', label: 'কাজ করে না' },
        { val: 'Tea stall / shop helper', label: 'দোকান / চায়ের দোকানে সাহায্য' },
        { val: 'Domestic help', label: 'গৃহস্থালি কাজ' },
        { val: 'Day labor / errands', label: 'দিনমজুরি / ছোট কাজ' },
      ]
    : [
        { val: 'None', label: 'Does not work' },
        { val: 'Tea stall / shop helper', label: 'Shop / tea stall helper' },
        { val: 'Domestic help', label: 'Domestic help' },
        { val: 'Day labor / errands', label: 'Day labor / errands' },
      ];
  const familyOptions = isBn
    ? [
        { val: 'Both parents together, low income', label: 'মা-বাবা একসাথে (স্বল্প আয়)' },
        { val: 'Single parent household', label: 'শুধু মা বা বাবা' },
        { val: 'Living with relatives / no parents', label: 'আত্মীয়ের কাছে / অভিভাবকহীন' },
        { val: 'Other family situation', label: 'অন্যান্য' },
      ]
    : [
        { val: 'Both parents together, low income', label: 'Both parents (low income)' },
        { val: 'Single parent household', label: 'Single parent' },
        { val: 'Living with relatives / no parents', label: 'With relatives / no parents' },
        { val: 'Other family situation', label: 'Other' },
      ];

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (step < 4) handleNext();
      }}
      noValidate
      className="max-w-2xl p-6 sm:p-8 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)] space-y-6"
    >
      {/* Top step header + Listen button */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
        <div>
          <p className="text-xs font-semibold text-primary">
            {isBn ? `ধাপ ${step} / ৪` : `Step ${step} of 4`}
          </p>
          <h2 className="text-xl font-bold text-text">
            {step === 1
              ? isBn
                ? 'শিশুর তথ্য'
                : 'Child Details'
              : step === 2
              ? isBn
                ? 'ঠিকানা ও অভিভাবক'
                : 'Location & Guardian'
              : step === 3
              ? isBn
                ? 'পড়াশোনা ও পরিস্থিতি'
                : 'Education & Situation'
              : isBn
              ? 'প্রয়োজন ও পর্যালোচনা'
              : 'Needs & Review'}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => speak(stepSpeechText(step))}
          className="touch-target inline-flex items-center gap-2 px-4 py-2 rounded-[10px] border border-primary text-primary text-sm font-medium hover:bg-soft transition"
        >
          <Volume2 className="w-4 h-4 text-accent" />
          <span>{isBn ? 'শুনুন' : 'Listen'}</span>
        </button>
      </div>

      {serverError && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-[#F5C2C2] bg-[#FDECEC] text-[#8F2424] text-sm"
        >
          {serverError}
        </div>
      )}

      {/* STEP 1 */}
      {step === 1 && (
        <div className="space-y-5">
          <div>
            <label htmlFor="easy-child-name" className="block text-sm font-semibold mb-1">
              {isBn ? '১. শিশুর পুরো নাম *' : '1. Child full name *'}
            </label>
            <p className="text-xs text-muted mb-2">
              {isBn ? 'উদাহরণ: তানভীর হাসান' : 'Example: Tanvir Hasan'}
            </p>
            <input
              id="easy-child-name"
              type="text"
              value={childName}
              onChange={(e) => setChildName(e.target.value)}
              className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
            />
            {fieldErrors.childName && (
              <p className="text-xs text-[#8F2424] mt-1 font-medium">{fieldErrors.childName}</p>
            )}
          </div>

          <div>
            <label htmlFor="easy-nickname" className="block text-sm font-semibold mb-1">
              {isBn ? 'ডাকনাম (ঐচ্ছিক — সবার জন্য নিরাপদ)' : 'Nickname (optional — shown before approval)'}
            </label>
            <p className="text-xs text-muted mb-2">
              {isBn ? 'উদাহরণ: তনু (আসল নাম নয়)' : 'Example: Tonu (not full legal name)'}
            </p>
            <input
              id="easy-nickname"
              type="text"
              maxLength={80}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
            />
          </div>

          <div>
            <label htmlFor="easy-age" className="block text-sm font-semibold mb-1">
              {isBn ? '২. শিশুর বয়স (বছর) *' : '2. Child age (years) *'}
            </label>
            <p className="text-xs text-muted mb-2">
              {isBn ? 'উদাহরণ: ৯ (৩ থেকে ১৮ বছরের মধ্যে)' : 'Example: 9 (between 3 and 18)'}
            </p>
            <input
              id="easy-age"
              type="number"
              min={3}
              max={18}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="touch-target w-32 px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
            />
            {fieldErrors.age && (
              <p className="text-xs text-[#8F2424] mt-1 font-medium">{fieldErrors.age}</p>
            )}
          </div>

          <div>
            <span className="block text-sm font-semibold mb-2">
              {isBn ? '৩. ছেলে না মেয়ে *' : '3. Gender *'}
            </span>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { val: 'boy', label: isBn ? 'ছেলে' : 'Boy' },
                  { val: 'girl', label: isBn ? 'মেয়ে' : 'Girl' },
                  { val: 'other', label: isBn ? 'অন্যান্য' : 'Other' },
                ] as const
              ).map((g) => (
                <button
                  key={g.val}
                  type="button"
                  onClick={() => setGender(g.val)}
                  className={`touch-target px-3 py-3 rounded-[10px] border text-sm font-medium transition ${
                    gender === g.val
                      ? 'bg-primary text-white border-primary'
                      : 'bg-bg border-border text-text hover:bg-soft'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <span className="block text-sm font-semibold">
              {isBn ? '৪. জন্ম নিবন্ধন সনদ আছে কি?' : '4. Does the child have a birth certificate?'}
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setHasBirthCert(false)}
                className={`touch-target px-4 py-3 rounded-[10px] border text-sm font-medium transition ${
                  !hasBirthCert
                    ? 'bg-primary text-white border-primary'
                    : 'bg-bg border-border text-text hover:bg-soft'
                }`}
              >
                {isBn ? 'না, সনদ নেই' : 'No certificate'}
              </button>
              <button
                type="button"
                onClick={() => setHasBirthCert(true)}
                className={`touch-target px-4 py-3 rounded-[10px] border text-sm font-medium transition ${
                  hasBirthCert
                    ? 'bg-primary text-white border-primary'
                    : 'bg-bg border-border text-text hover:bg-soft'
                }`}
              >
                {isBn ? 'হ্যাঁ, আছে' : 'Yes, has certificate'}
              </button>
            </div>
            {hasBirthCert && (
              <div>
                <label htmlFor="easy-breg" className="block text-xs font-semibold mb-1">
                  {isBn ? 'জন্ম নিবন্ধন নম্বর *' : 'Birth registration number *'}
                </label>
                <p className="text-xs text-muted mb-1.5">
                  {isBn ? 'উদাহরণ: 20172612345678901' : 'Example: 20172612345678901'}
                </p>
                <input
                  id="easy-breg"
                  type="text"
                  value={birthRegNumber}
                  onChange={(e) => setBirthRegNumber(e.target.value)}
                  className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
                />
                {fieldErrors.birthRegNumber && (
                  <p className="text-xs text-[#8F2424] mt-1 font-medium">
                    {fieldErrors.birthRegNumber}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 2 */}
      {step === 2 && (
        <div className="space-y-5">
          <div>
            <label htmlFor="easy-district" className="block text-sm font-semibold mb-1">
              {isBn ? '১. জেলা বাছাই করুন *' : '1. Select district *'}
            </label>
            <p className="text-xs text-muted mb-2">
              {isBn ? 'উদাহরণ: ঢাকা' : 'Example: Dhaka'}
            </p>
            <select
              id="easy-district"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
            >
              {lookups?.districts.map((d) => (
                <option key={d.code} value={d.code}>
                  {isBn ? d.name_bn : d.name_en}
                </option>
              ))}
            </select>
            {fieldErrors.district && (
              <p className="text-xs text-[#8F2424] mt-1 font-medium">{fieldErrors.district}</p>
            )}
          </div>

          <div>
            <label htmlFor="easy-upazila" className="block text-sm font-semibold mb-1">
              {isBn ? '২. এলাকা / উপজেলা *' : '2. Area / Upazila *'}
            </label>
            <p className="text-xs text-muted mb-2">
              {isBn ? 'উদাহরণ: মিরপুর-১১ বা কামরাঙ্গীরচর' : 'Example: Mirpur-11 or Kamrangirchar'}
            </p>
            <input
              id="easy-upazila"
              type="text"
              value={upazila}
              onChange={(e) => setUpazila(e.target.value)}
              className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
            />
            {fieldErrors.upazila && (
              <p className="text-xs text-[#8F2424] mt-1 font-medium">{fieldErrors.upazila}</p>
            )}
          </div>

          <div>
            <label htmlFor="easy-phone" className="block text-sm font-semibold mb-1">
              {isBn ? '৩. অভিভাবকের মোবাইল নম্বর *' : '3. Guardian phone number *'}
            </label>
            <p className="text-xs text-muted mb-2">
              {isBn ? 'উদাহরণ: 017XXXXXXXX' : 'Example: +88017XXXXXXXX'}
            </p>
            <input
              id="easy-phone"
              type="text"
              value={guardianPhone}
              onChange={(e) => setGuardianPhone(e.target.value)}
              className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
            />
            {fieldErrors.guardianPhone && (
              <p className="text-xs text-[#8F2424] mt-1 font-medium">{fieldErrors.guardianPhone}</p>
            )}
          </div>
        </div>
      )}

      {/* STEP 3 */}
      {step === 3 && (
        <div className="space-y-5">
          <div>
            <span className="block text-sm font-semibold mb-2">
              {isBn ? '১. কোন শ্রেণিতে ভর্তি হতে চায়? *' : '1. Which class? *'}
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {classOptions.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setTargetClass(cls)}
                  className={`touch-target px-3 py-2.5 rounded-[10px] border text-xs font-medium transition ${
                    targetClass === cls
                      ? 'bg-primary text-white border-primary'
                      : 'bg-bg border-border text-text hover:bg-soft'
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-sm font-semibold mb-2">
              {isBn ? '২. স্কুলে না যাওয়ার প্রধান কারণ কী? *' : '2. Main reason for not attending? *'}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {lookups?.barriers.map((b) => (
                <button
                  key={b.code}
                  type="button"
                  onClick={() => setPrimaryBarrier(b.code)}
                  className={`touch-target px-3.5 py-2.5 rounded-[10px] border text-xs font-medium text-left transition ${
                    primaryBarrier === b.code
                      ? 'bg-primary text-white border-primary'
                      : 'bg-bg border-border text-text hover:bg-soft'
                  }`}
                >
                  {isBn ? b.label_bn : b.label_en}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-sm font-semibold mb-2">
              {isBn ? '৩. শিশু কি কোনো কাজ করে?' : '3. Daily work'}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {workOptions.map((w) => (
                <button
                  key={w.val}
                  type="button"
                  onClick={() => setDailyWorkType(w.val)}
                  className={`touch-target px-3.5 py-2.5 rounded-[10px] border text-xs font-medium text-left transition ${
                    dailyWorkType === w.val
                      ? 'bg-primary text-white border-primary'
                      : 'bg-bg border-border text-text hover:bg-soft'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-sm font-semibold mb-2">
              {isBn ? '৪. পরিবারের অবস্থা' : '4. Family situation'}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {familyOptions.map((f) => (
                <button
                  key={f.val}
                  type="button"
                  onClick={() => setFamilySituation(f.val)}
                  className={`touch-target px-3.5 py-2.5 rounded-[10px] border text-xs font-medium text-left transition ${
                    familySituation === f.val
                      ? 'bg-primary text-white border-primary'
                      : 'bg-bg border-border text-text hover:bg-soft'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="easy-situation" className="block text-sm font-semibold mb-1">
              {isBn ? 'বর্তমান অবস্থা (ঐচ্ছিক)' : 'Current situation (optional)'}
            </label>
            <p className="text-xs text-muted mb-1.5">
              {isBn ? 'উদাহরণ: ৪ মাস ধরে স্কুলে যাচ্ছে না' : 'Example: Out of school for 4 months'}
            </p>
            <input
              id="easy-situation"
              type="text"
              value={currentSituation}
              onChange={(e) => setCurrentSituation(e.target.value)}
              className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
            />
          </div>

          <div>
            <label htmlFor="easy-story" className="block text-sm font-semibold mb-1">
              {isBn ? 'সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)' : 'Short background story (optional)'}
            </label>
            <p className="text-xs text-muted mb-1.5">
              {isBn
                ? 'কোনো নাম, ঠিকানা বা ফোন নম্বর লিখবেন না।'
                : 'Do not include name, address, or phone number.'}
            </p>
            <textarea
              id="easy-story"
              rows={2}
              value={story}
              onChange={(e) => setStory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
            />
          </div>
        </div>
      )}

      {/* STEP 4: Needs & Review */}
      {step === 4 && (
        <div className="space-y-5">
          <div>
            <span className="block text-sm font-semibold mb-1">
              {isBn ? '১. কী কী সহায়তা প্রয়োজন? *' : '1. What does the child need? *'}
            </span>
            <p className="text-xs text-muted mb-2">
              {isBn
                ? 'টাকার পরিমাণ লিখতে হবে না; যাচাইয়ের সময় নির্ধারিত খরচ যোগ হবে।'
                : 'You do not need to enter amounts; standard costs are applied automatically.'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {lookups?.need_types.map((nt) => {
                const active = selectedNeeds.includes(nt.code);
                return (
                  <button
                    key={nt.code}
                    type="button"
                    onClick={() => toggleNeed(nt.code)}
                    className={`touch-target px-4 py-3 rounded-[10px] border text-sm font-medium text-left flex items-center justify-between transition ${
                      active
                        ? 'bg-primary text-white border-primary'
                        : 'bg-bg border-border text-text hover:bg-soft'
                    }`}
                  >
                    <span>{isBn ? nt.label_bn : nt.label_en}</span>
                    {active && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
            {fieldErrors.needs && (
              <p className="text-xs text-[#8F2424] mt-1 font-medium">{fieldErrors.needs}</p>
            )}
          </div>

          <div className="p-4 rounded-2xl border border-border bg-bg space-y-2 text-sm">
            <h3 className="font-bold text-primary">
              {isBn ? 'আপনার তথ্য মিলিয়ে দেখুন' : 'Review your answers'}
            </h3>
            <p>
              <strong>{isBn ? 'নাম ও বয়স:' : 'Name & Age:'}</strong> {childName} ({age})
            </p>
            <p>
              <strong>{isBn ? 'এলাকা:' : 'Location:'}</strong> {upazila}, {districtLabel(district)}
            </p>
            <p>
              <strong>{isBn ? 'শ্রেণি ও কারণ:' : 'Class & Reason:'}</strong> {targetClass} •{' '}
              {barrierLabel(primaryBarrier)}
            </p>
            <p>
              <strong>{isBn ? 'প্রয়োজন:' : 'Needs:'}</strong>{' '}
              {selectedNeeds.map((code) => needLabel(code)).join(', ')}
            </p>
          </div>
        </div>
      )}

      {/* Navigation buttons */}
      <div className="flex items-center justify-between pt-2">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => {
              setFieldErrors({});
              setStep((s) => (s - 1) as 1 | 2 | 3 | 4);
            }}
            className="touch-target inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] border border-border bg-card text-sm font-medium hover:bg-soft transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isBn ? 'পেছনে' : 'Back'}</span>
          </button>
        ) : (
          <span />
        )}

        {step < 4 ? (
          <button
            key="next-step-btn"
            type="button"
            onClick={handleNext}
            className="touch-target inline-flex items-center gap-1.5 px-6 py-2.5 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover transition"
          >
            <span>{isBn ? 'পরবর্তী' : 'Next'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            key="submit-app-btn"
            type="button"
            onClick={() => void submitForm()}
            disabled={submitting}
            className="touch-target inline-flex items-center gap-2 px-6 py-2.5 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-60 transition"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            <span>
              {submitting
                ? isBn
                  ? 'জমা হচ্ছে...'
                  : 'Submitting...'
                : isBn
                ? 'আবেদন জমা দিন'
                : 'Submit Application'}
            </span>
          </button>
        )}
      </div>
    </form>
  );
}
