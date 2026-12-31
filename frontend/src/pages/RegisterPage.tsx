import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

export function RegisterPage() {
  const { t, lang, lookups } = useApp();
  const { register } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'family' | 'supporter' | 'school'>('supporter');
  const [organizationName, setOrganizationName] = useState('');
  const [phone, setPhone] = useState('');
  const [district, setDistrict] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register({
        email,
        password,
        full_name: fullName,
        role,
        organization_name: organizationName || undefined,
        phone: phone || undefined,
        district: district || undefined,
      });
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="p-6 sm:p-8 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <h1 className="text-2xl font-bold mb-2">{t.navRegister}</h1>
        <p className="text-xs text-[var(--muted)] mb-6">
          Self-registered accounts start as pending and never grant access to a child’s identity until verified by an admin.
        </p>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl border border-[#D7A69F] bg-[#F7ECEA] text-[#7D2E25] text-sm"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reg-role" className="block text-sm font-medium mb-1">
              Role
            </label>
            <select
              id="reg-role"
              value={role}
              onChange={(e) => setRole(e.target.value as 'family' | 'supporter' | 'school')}
              className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            >
              <option value="supporter">Supporter (Individual / NGO)</option>
              <option value="family">Family / Helper</option>
              <option value="school">School</option>
            </select>
          </div>

          <div>
            <label htmlFor="reg-name" className="block text-sm font-medium mb-1">
              Full name
            </label>
            <input
              id="reg-name"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>

          {role !== 'family' && (
            <div>
              <label htmlFor="reg-org" className="block text-sm font-medium mb-1">
                Organisation / School name
              </label>
              <input
                id="reg-org"
                type="text"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
          )}

          <div>
            <label htmlFor="reg-email" className="block text-sm font-medium mb-1">
              Email
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-sm font-medium mb-1">
              Password (min 8 chars)
            </label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="reg-phone" className="block text-sm font-medium mb-1">
                Phone
              </label>
              <input
                id="reg-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div>
              <label htmlFor="reg-district" className="block text-sm font-medium mb-1">
                {t.districtLabel}
              </label>
              <select
                id="reg-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="touch-target w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              >
                <option value="">Select</option>
                {lookups?.districts.map((d) => (
                  <option key={d.code} value={d.code}>
                    {lang === 'bn' ? d.name_bn : d.name_en}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="touch-target w-full px-4 py-3 rounded-xl bg-[var(--primary)] text-[#FAF8F3] font-medium hover:bg-[var(--primary-hover)] disabled:opacity-60 transition"
          >
            {submitting ? 'Creating account...' : t.navRegister}
          </button>
        </form>

        <p className="mt-4 text-sm text-[var(--muted)]">
          Already registered?{' '}
          <Link to="/login" className="text-[var(--primary)] underline font-medium">
            {t.navLogin}
          </Link>
        </p>
      </div>
    </div>
  );
}
