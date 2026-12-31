import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { renderGoogleButton } from '../lib/googleAuth';

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string) || '';

export function RegisterPage() {
  const { t, lang, lookups } = useApp();
  const { register, googleLogin } = useAuth();
  const navigate = useNavigate();

  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const roleRef = useRef<'family' | 'supporter'>('supporter');
  const [googleStep, setGoogleStep] = useState<'none' | 'needs_password'>('none');
  const [pendingGoogleToken, setPendingGoogleToken] = useState<string | null>(null);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [googleInfo, setGoogleInfo] = useState<string | null>(null);
  const [googleLinkPassword, setGoogleLinkPassword] = useState('');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'family' | 'supporter'>('supporter');
  const [organizationName, setOrganizationName] = useState('');
  const [phone, setPhone] = useState('');
  const [district, setDistrict] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  roleRef.current = role;

  const handleGoogleCredential = async (credential: string) => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await googleLogin({ id_token: credential, role: roleRef.current });
      if (res.status === 'authenticated' && res.user) {
        navigate(res.user.role === 'admin' ? '/admin' : '/dashboard');
      } else if (res.status === 'needs_password') {
        setPendingGoogleToken(credential);
        setGoogleEmail(res.email || null);
        setGoogleInfo(res.message_bn || null);
        setGoogleStep('needs_password');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'গুগল দিয়ে নিবন্ধন করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !googleBtnRef.current) return;
    return renderGoogleButton(
      googleBtnRef.current,
      GOOGLE_CLIENT_ID,
      (cred) => void handleGoogleCredential(cred),
      { width: 340, text: 'signup_with' }
    );
  }, []);

  const handleLinkPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingGoogleToken) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await googleLogin({
        id_token: pendingGoogleToken,
        password: googleLinkPassword,
      });
      if (res.status === 'authenticated' && res.user) {
        navigate(res.user.role === 'admin' ? '/admin' : '/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'অ্যাকাউন্ট লিংক করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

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
    <div className="max-w-md mx-auto py-12">
      <div className="p-6 sm:p-8 rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(23,32,29,0.05)]">
        <h1 className="text-2xl font-bold mb-2">{t.navRegister}</h1>
        <p className="text-xs text-muted mb-6">
          Self-registered accounts start as pending and never grant access to a child’s identity until verified by an admin.
        </p>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl border border-[#F5C2C2] bg-[#FDECEC] text-[#8F2424] text-sm"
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
              onChange={(e) => setRole(e.target.value as 'family' | 'supporter')}
              className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
            >
              <option value="supporter">Supporter (Individual / NGO)</option>
              <option value="family">Student</option>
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
              className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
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
                className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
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
              className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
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
              className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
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
                className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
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
                className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-sm"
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
            className="touch-target w-full px-4 py-3 rounded-[10px] bg-primary text-white font-medium hover:bg-primary-hover disabled:opacity-60 transition"
          >
            {submitting ? 'Creating account...' : t.navRegister}
          </button>
        </form>

        {googleStep === 'needs_password' && (
          <form onSubmit={handleLinkPassword} className="mt-4 p-4 rounded-xl border border-primary/30 bg-soft/60 space-y-3">
            <p className="text-xs font-medium text-text">
              {googleInfo || 'এই ইমেইলে আগে থেকে অ্যাকাউন্ট আছে। গুগল লিংক করতে একবার পাসওয়ার্ড দিন।'}
              {googleEmail ? ` (${googleEmail})` : ''}
            </p>
            <input
              type="password"
              required
              placeholder="আপনার বর্তমান পাসওয়ার্ড"
              value={googleLinkPassword}
              onChange={(e) => setGoogleLinkPassword(e.target.value)}
              className="touch-target w-full px-3.5 py-2.5 rounded-[10px] border border-border bg-card text-sm"
            />
            <button
              type="submit"
              disabled={submitting}
              className="touch-target w-full px-4 py-2.5 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-60 transition"
            >
              লিংক করে প্রবেশ করুন
            </button>
          </form>
        )}

        {GOOGLE_CLIENT_ID && googleStep === 'none' && (
          <div className="mt-5 pt-4 border-t border-border space-y-2">
            <p className="text-xs text-muted text-center">
              {lang === 'bn' ? 'অথবা গুগল দিয়ে নিবন্ধন করুন (উপরের ভূমিকা অনুযায়ী)' : 'Or sign up with Google using the role above'}
            </p>
            <div className="flex justify-center">
              <div ref={googleBtnRef} />
            </div>
          </div>
        )}

        <p className="mt-4 text-sm text-muted">
          Already registered?{' '}
          <Link to="/login" className="text-primary underline font-medium">
            {t.navLogin}
          </Link>
        </p>
      </div>
    </div>
  );
}
