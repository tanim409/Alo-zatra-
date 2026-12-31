import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { CaseItem } from '../types';

interface NeedDraft {
  need_type: string;
  description: string;
  amount_required: string;
}

export function ApplyPage() {
  const { lang, lookups, districtLabel, barrierLabel, needLabel } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  // Step 1: Child
  const [childName, setChildName] = useState('');
  const [age, setAge] = useState('9');
  const [gender, setGender] = useState<'boy' | 'girl' | 'other'>('boy');
  const [district, setDistrict] = useState('dhaka');
  const [upazila, setUpazila] = useState('');
  const [address, setAddress] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [hasBirthCert, setHasBirthCert] = useState(false);
  const [birthRegNumber, setBirthRegNumber] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  // Step 2: Situation
  const [inSchool, setInSchool] = useState(false);
  const [schoolName, setSchoolName] = useState('');
  const [targetClass, setTargetClass] = useState('Class 3');
  const [primaryBarrier, setPrimaryBarrier] = useState('cost');
  const [selectedBarriers, setSelectedBarriers] = useState<string[]>(['cost']);
  const [story, setStory] = useState('');

  // Step 3: Needs
  const [needs, setNeeds] = useState<NeedDraft[]>([
    { need_type: 'books', description: 'Textbooks & notebooks', amount_required: '1500' },
  ]);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-center space-y-4">
          <h1 className="text-2xl font-bold">Apply for a child</h1>
          <p className="text-sm text-[var(--muted)]">
            Please sign in first (or use a one-click demo account) to submit a child application.
          </p>
          <Link
            to="/login"
            className="touch-target inline-flex items-center px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[#FAF8F3] font-medium"
          >
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  const toggleBarrier = (code: string) => {
    setSelectedBarriers((prev) =>
      prev.includes(code) ? prev.filter((b) => b !== code) : [...prev, code]
    );
  };

  const addNeed = () => {
    setNeeds((prev) => [
      ...prev,
      { need_type: 'uniform', description: '', amount_required: '1000' },
    ]);
  };

  const removeNeed = (idx: number) => {
    setNeeds((prev) => prev.filter((_, i) => i !== idx));
  };

  const validateStep = (s: number): string | null => {
    if (s === 1) {
      if (childName.trim().length < 2) return 'Child name must be at least 2 characters.';
      const ageNum = Number(age);
      if (Number.isNaN(ageNum) || ageNum < 3 || ageNum > 18) return 'Age must be between 3 and 18.';
      if (!upazila.trim()) return 'Area / Upazila is required.';
      if (guardianPhone.trim().length < 6) return 'Guardian phone is required.';
      if (hasBirthCert && birthRegNumber.trim().length < 4) {
        return 'Enter the birth registration number or choose "No certificate".';
      }
    }
    if (s === 2) {
      if (!targetClass.trim()) return 'Target class is required.';
      if (!primaryBarrier) return 'Primary barrier is required.';
    }
    if (s === 3) {
      for (const n of needs) {
        if (!n.amount_required || Number(n.amount_required) <= 0) {
          return 'Each need item must have a positive amount.';
        }
      }
    }
    return null;
  };

  const nextStep = () => {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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
          address: address || null,
          guardian_name: guardianName || null,
          guardian_phone: guardianPhone,
          in_school: inSchool,
          school_name: schoolName || null,
          target_class: targetClass,
          story: story || null,
          primary_barrier: primaryBarrier,
          barriers: selectedBarriers.length > 0 ? selectedBarriers : [primaryBarrier],
          has_birth_certificate: hasBirthCert,
          birth_reg_number: hasBirthCert ? birthRegNumber : null,
          needs: needs.map((n) => ({
            need_type: n.need_type,
            description: n.description || null,
            amount_required: Number(n.amount_required),
          })),
        }),
      });

      if (photoFile) {
        const fd = new FormData();
        fd.append('file', photoFile);
        await apiFetch(`/cases/${created.case_code}/photo`, {
          method: 'POST',
          body: fd,
        }).catch(() => {
          // photo upload is optional if storage bucket policy is still provisioning
        });
      }

      navigate(`/cases/${created.case_code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold mb-2">Apply for a child</h1>
        <p className="text-sm text-[var(--muted)]">
          3-step application. Identity fields are hidden on public pages.
        </p>
      </div>

      {/* Step Indicator */}
      <div className="grid grid-cols-4 gap-2 text-xs font-medium">
        {[
          { n: 1, label: '1. Child' },
          { n: 2, label: '2. Situation' },
          { n: 3, label: '3. Needs' },
          { n: 4, label: '4. Review' },
        ].map((item) => (
          <div
            key={item.n}
            className={`p-2.5 rounded-xl border text-center ${
              step === item.n
                ? 'bg-[var(--primary)] text-[#FAF8F3] border-[var(--primary)]'
                : step > item.n
                ? 'bg-[var(--surface)] text-[var(--primary)] border-[var(--accent)]'
                : 'bg-[var(--bg)] text-[var(--muted)] border-[var(--border)]'
            }`}
          >
            {item.label}
          </div>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-[#D7A69F] bg-[#F7ECEA] text-[#7D2E25] text-sm"
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-5"
      >
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Step 1: Child & Guardian</h2>
            <div>
              <label htmlFor="child-name" className="block text-sm font-medium mb-1">
                Child full name *
              </label>
              <input
                id="child-name"
                type="text"
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="child-age" className="block text-sm font-medium mb-1">
                  Age (3-18) *
                </label>
                <input
                  id="child-age"
                  type="number"
                  min={3}
                  max={18}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>
              <div>
                <label htmlFor="child-gender" className="block text-sm font-medium mb-1">
                  Gender *
                </label>
                <select
                  id="child-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'boy' | 'girl' | 'other')}
                  className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                >
                  <option value="boy">Boy</option>
                  <option value="girl">Girl</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="child-district" className="block text-sm font-medium mb-1">
                  District *
                </label>
                <select
                  id="child-district"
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
                <label htmlFor="child-upazila" className="block text-sm font-medium mb-1">
                  Area / Upazila *
                </label>
                <input
                  id="child-upazila"
                  type="text"
                  value={upazila}
                  onChange={(e) => setUpazila(e.target.value)}
                  className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="child-address" className="block text-sm font-medium mb-1">
                Address (protected)
              </label>
              <input
                id="child-address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="guardian-name" className="block text-sm font-medium mb-1">
                  Guardian name
                </label>
                <input
                  id="guardian-name"
                  type="text"
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>
              <div>
                <label htmlFor="guardian-phone" className="block text-sm font-medium mb-1">
                  Guardian phone *
                </label>
                <input
                  id="guardian-phone"
                  type="text"
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>
            </div>

            <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] space-y-3">
              <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasBirthCert}
                  onChange={(e) => setHasBirthCert(e.target.checked)}
                  className="w-5 h-5 accent-[var(--primary)]"
                />
                <span>Child has a birth registration certificate</span>
              </label>
              {hasBirthCert ? (
                <div>
                  <label htmlFor="birth-reg" className="block text-xs font-medium mb-1">
                    Birth registration number (stored only as HMAC + last 4 digits)
                  </label>
                  <input
                    id="birth-reg"
                    type="text"
                    value={birthRegNumber}
                    onChange={(e) => setBirthRegNumber(e.target.value)}
                    placeholder="17-digit number"
                    className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm"
                  />
                </div>
              ) : (
                <p className="text-xs text-[var(--muted)]">
                  No certificate selected: a temporary ID (TMP-...) will be issued automatically.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="child-photo" className="block text-sm font-medium mb-1">
                Child photo (optional, stored in private bucket)
              </label>
              <input
                id="child-photo"
                type="file"
                accept="image/*"
                onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                className="text-sm"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Step 2: Education & Barriers</h2>
            <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={inSchool}
                onChange={(e) => setInSchool(e.target.checked)}
                className="w-5 h-5 accent-[var(--primary)]"
              />
              <span>Currently enrolled in school (needs support to stay)</span>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="target-class" className="block text-sm font-medium mb-1">
                  Target / Current Class *
                </label>
                <input
                  id="target-class"
                  type="text"
                  value={targetClass}
                  onChange={(e) => setTargetClass(e.target.value)}
                  className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>
              <div>
                <label htmlFor="school-name" className="block text-sm font-medium mb-1">
                  School name (if any)
                </label>
                <input
                  id="school-name"
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="primary-barrier" className="block text-sm font-medium mb-1">
                Primary barrier *
              </label>
              <select
                id="primary-barrier"
                value={primaryBarrier}
                onChange={(e) => {
                  const val = e.target.value;
                  setPrimaryBarrier(val);
                  if (!selectedBarriers.includes(val)) {
                    setSelectedBarriers((prev) => [...prev, val]);
                  }
                }}
                className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              >
                {lookups?.barriers.map((b) => (
                  <option key={b.code} value={b.code}>
                    {lang === 'bn' ? b.label_bn : b.label_en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-sm font-medium mb-2">All barriers (creates action plan)</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {lookups?.barriers.map((b) => (
                  <label
                    key={b.code}
                    className="flex items-center gap-2 p-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedBarriers.includes(b.code)}
                      onChange={() => toggleBarrier(b.code)}
                      className="w-4 h-4 accent-[var(--primary)]"
                    />
                    <span>{lang === 'bn' ? b.label_bn : b.label_en}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="story" className="block text-sm font-medium mb-1">
                Background / Story
              </label>
              <textarea
                id="story"
                rows={3}
                value={story}
                onChange={(e) => setStory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Step 3: Item-wise Needs</h2>
              <button
                type="button"
                onClick={addNeed}
                className="touch-target inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[var(--primary)] text-[var(--primary)] text-xs font-medium"
              >
                <Plus className="w-4 h-4" /> Add item
              </button>
            </div>

            {needs.map((n, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={n.need_type}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNeeds((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, need_type: val } : item))
                      );
                    }}
                    className="touch-target px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm"
                  >
                    {lookups?.need_types.map((nt) => (
                      <option key={nt.code} value={nt.code}>
                        {lang === 'bn' ? nt.label_bn : nt.label_en}
                      </option>
                    ))}
                  </select>
                  {needs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeNeed(idx)}
                      aria-label="Remove need"
                      className="touch-target p-2 text-[#7D2E25]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Description"
                    value={n.description}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNeeds((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, description: val } : item))
                      );
                    }}
                    className="touch-target px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder="Amount (BDT)"
                    value={n.amount_required}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNeeds((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, amount_required: val } : item
                        )
                      );
                    }}
                    className="touch-target px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Step 4: Review & Submit</h2>
            <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm space-y-2">
              <p>
                <strong>Child:</strong> {childName} ({age} yrs, {gender})
              </p>
              <p>
                <strong>Location:</strong> {upazila}, {districtLabel(district)}
              </p>
              <p>
                <strong>Target class:</strong> {targetClass}
              </p>
              <p>
                <strong>Primary barrier:</strong> {barrierLabel(primaryBarrier)}
              </p>
              <p>
                <strong>Birth certificate:</strong>{' '}
                {hasBirthCert ? `Yes (ending ${birthRegNumber.slice(-4)})` : 'No (Temporary ID will be issued)'}
              </p>
              <div>
                <strong>Needs:</strong>
                <ul className="list-disc list-inside mt-1">
                  {needs.map((n, i) => (
                    <li key={i}>
                      {needLabel(n.need_type)}: ৳{n.amount_required} {n.description ? `(${n.description})` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4)}
              className="touch-target px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-medium"
            >
              Back
            </button>
          ) : (
            <span />
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={nextStep}
              className="touch-target px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-sm font-medium"
            >
              Next
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="touch-target inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-sm font-medium disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              <span>{submitting ? 'Submitting...' : 'Submit Application'}</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
