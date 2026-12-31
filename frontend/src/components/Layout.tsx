import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Clock,
  Contrast,
  FilePlus2,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Type,
  X,
} from 'lucide-react';
import { ChatWidget } from './chat/ChatWidget';
import { NotificationBell } from './NotificationBell';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

export function Layout({ children }: { children: React.ReactNode }) {
  const { t, lang, toggleLang, highContrast, toggleHighContrast, largeText, toggleLargeText } =
    useApp();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const isFamily = user?.role === 'family';
  const isSupporter = user?.role === 'supporter';
  const useUnifiedNav = isFamily || isSupporter;
  const currentTab =
    new URLSearchParams(location.search).get('tab') ||
    (isSupporter ? 'verified' : 'overview');
  const familyNavItems = [
    {
      key: 'overview',
      to: '/dashboard?tab=overview',
      label: lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
      active: location.pathname === '/dashboard' && currentTab === 'overview',
    },
    {
      key: 'apply',
      to: '/dashboard?tab=apply',
      label: lang === 'bn' ? 'আবেদন/রিপোর্ট' : 'Apply/Report',
      icon: <FilePlus2 className="w-4 h-4 shrink-0" />,
      active: location.pathname === '/dashboard' && currentTab === 'apply',
    },
    {
      key: 'work',
      to: '/dashboard?tab=work',
      label: lang === 'bn' ? 'আমার আবেদন' : 'My application',
      icon: <Briefcase className="w-4 h-4 shrink-0" />,
      active: location.pathname === '/dashboard' && currentTab === 'work',
    },
  ];
  const supporterNavItems = [
    {
      key: 'verified',
      to: '/dashboard?tab=verified',
      label: lang === 'bn' ? 'যাচাইকৃত' : 'Verified',
      icon: <CheckCircle2 className="w-4 h-4 shrink-0" />,
      active: location.pathname === '/dashboard' && currentTab === 'verified',
    },
    {
      key: 'unverified',
      to: '/dashboard?tab=unverified',
      label: lang === 'bn' ? 'অযাচাইকৃত' : 'Unverified',
      icon: <Clock className="w-4 h-4 shrink-0" />,
      active: location.pathname === '/dashboard' && currentTab === 'unverified',
    },
    {
      key: 'track',
      to: '/dashboard?tab=track',
      label: lang === 'bn' ? 'খোঁজখবর' : 'Track',
      icon: <Briefcase className="w-4 h-4 shrink-0" />,
      active: location.pathname === '/dashboard' && currentTab === 'track',
    },
    {
      key: 'requests',
      to: '/dashboard?tab=requests',
      label: lang === 'bn' ? 'আমার অনুরোধ' : 'My requests',
      icon: <FolderKanban className="w-4 h-4 shrink-0" />,
      active: location.pathname === '/dashboard' && currentTab === 'requests',
    },
  ];
  const roleNavItems = isSupporter ? supporterNavItems : familyNavItems;

  const roleBadgeLabel =
    user?.role === 'admin'
      ? t.roleAdmin
      : user?.role === 'supporter'
      ? t.roleSupporter
      : t.roleStudent;

  const roleBadgeStyle =
    user?.role === 'admin'
      ? 'bg-[#FFF3E8] text-[#9A4B16] border-[#F3D1B0]'
      : user?.role === 'supporter'
      ? 'bg-[#EAF2FB] text-[#174E86] border-[#C3DAF4]'
      : 'bg-soft text-primary border-primary/25';

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      {/* Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur-xs">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="touch-target inline-flex items-center gap-2 font-bold text-lg text-primary"
          >
            <ShieldCheck className="w-6 h-6 text-accent" />
            <span>{t.brand}</span>
          </Link>

          {/* Desktop Nav */}
          <nav
            className={`${isSupporter ? 'hidden xl:flex' : 'hidden md:flex'} items-center gap-1`}
            aria-label="Main navigation"
          >
            {useUnifiedNav ? (
              roleNavItems.map((item) => (
                <Link
                  key={item.key}
                  to={item.to}
                  aria-current={item.active ? 'page' : undefined}
                  className={`touch-target px-3 py-2 rounded-[10px] text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    item.active
                      ? 'bg-soft text-primary font-semibold'
                      : 'text-text hover:bg-soft hover:text-primary'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </Link>
              ))
            ) : (
              <>
                <Link
                  to="/cases"
                  className="touch-target px-3 py-2 rounded-[10px] text-sm font-medium hover:bg-soft hover:text-primary transition inline-flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {t.navCases}
                </Link>
                {!user && (
                  <a
                    href="/#how-it-works"
                    className="touch-target px-3 py-2 rounded-[10px] text-sm font-medium hover:bg-soft hover:text-primary transition inline-flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {t.navHowItWorks}
                  </a>
                )}
                {user && (
                  <Link
                    to={user.role === 'admin' ? '/admin' : '/dashboard'}
                    className="touch-target px-3 py-2 rounded-[10px] text-sm font-medium hover:bg-soft hover:text-primary transition inline-flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {user.role === 'admin' ? 'Admin' : t.navDashboard}
                  </Link>
                )}
              </>
            )}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleHighContrast}
              aria-pressed={highContrast}
              title={t.highContrast}
              className={`touch-target px-2.5 py-2 rounded-[10px] border text-xs font-medium inline-flex items-center gap-1 transition ${
                highContrast
                  ? 'bg-primary text-white border-primary'
                  : 'border-border bg-card text-text hover:bg-soft'
              }`}
            >
              <Contrast className="w-4 h-4" />
              <span className="sr-only">{t.highContrast}</span>
            </button>

            <button
              type="button"
              onClick={toggleLargeText}
              aria-pressed={largeText}
              title={t.largeText}
              className={`touch-target px-2.5 py-2 rounded-[10px] border text-xs font-medium inline-flex items-center gap-1 transition ${
                largeText
                  ? 'bg-primary text-white border-primary'
                  : 'border-border bg-card text-text hover:bg-soft'
              }`}
            >
              <Type className="w-4 h-4" />
              <span className="sr-only">{t.largeText}</span>
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className="touch-target px-3 py-2 rounded-[10px] border border-border bg-card text-xs font-semibold hover:bg-soft hover:text-primary transition"
            >
              {lang === 'bn' ? 'EN' : 'বাং'}
            </button>

            {user && <NotificationBell />}

            {user ? (
              useUnifiedNav ? (
                <div ref={profileRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setProfileOpen((v) => !v)}
                    aria-expanded={profileOpen}
                    aria-haspopup="menu"
                    className={`touch-target inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer ${roleBadgeStyle}`}
                  >
                    <span className="hidden lg:inline">{user.full_name}</span>
                    <span className="hidden lg:inline">•</span>
                    <span>{roleBadgeLabel}</span>
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  </button>
                  {profileOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-52 rounded-2xl border border-border bg-card shadow-xl p-1.5 z-50"
                    >
                      <div className="px-3 py-2 border-b border-border mb-1">
                        <p className="text-xs font-bold text-text truncate">{user.full_name}</p>
                        <p className="text-[11px] text-muted truncate">{user.email}</p>
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileOpen(false);
                          logout();
                          navigate('/');
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-[10px] text-xs font-medium text-[#8F2424] hover:bg-[#FDECEC] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        <span>{t.navLogout}</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-2">
                  <span
                    title={user.full_name}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold ${roleBadgeStyle}`}
                  >
                    <span className="hidden lg:inline">{user.full_name} •</span>
                    <span>{roleBadgeLabel}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      navigate('/');
                    }}
                    className="touch-target inline-flex items-center px-3.5 py-2 rounded-[10px] border border-border bg-card text-sm font-medium hover:bg-soft hover:text-primary transition"
                  >
                    {t.navLogout}
                  </button>
                </div>
              )
            ) : (
              <Link
                to="/login"
                className="touch-target inline-flex items-center px-4 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover transition"
              >
                {t.navLogin}
              </Link>
            )}

            {!useUnifiedNav && (
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Toggle menu"
                className="md:hidden touch-target p-2 rounded-[10px] border border-border bg-card inline-flex items-center justify-center"
              >
                {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}
          </div>
        </div>

        {/* Mobile Nav */}
        {menuOpen && (
          <nav className="md:hidden border-t border-border bg-card px-4 py-3 flex flex-col gap-1">
            {user?.role !== 'family' && (
              <Link
                to="/cases"
                onClick={() => setMenuOpen(false)}
                className="touch-target px-3 py-2 rounded-[10px] text-sm font-medium hover:bg-soft flex items-center"
              >
                {t.navCases}
              </Link>
            )}
            {!user && (
              <a
                href="/#how-it-works"
                onClick={() => setMenuOpen(false)}
                className="touch-target px-3 py-2 rounded-[10px] text-sm font-medium hover:bg-soft flex items-center"
              >
                {t.navHowItWorks}
              </a>
            )}
            {user && (
              <>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted truncate">{user.full_name}</span>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full border text-xs font-semibold ${roleBadgeStyle}`}
                  >
                    {roleBadgeLabel}
                  </span>
                </div>
                <Link
                  to={user.role === 'admin' ? '/admin' : '/dashboard'}
                  onClick={() => setMenuOpen(false)}
                  className="touch-target px-3 py-2 rounded-[10px] text-sm font-medium hover:bg-soft flex items-center"
                >
                  {user.role === 'admin' ? 'Admin' : t.navDashboard}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMenuOpen(false);
                    navigate('/');
                  }}
                  className="touch-target text-left px-3 py-2 rounded-[10px] text-sm font-medium hover:bg-soft"
                >
                  {t.navLogout}
                </button>
              </>
            )}
          </nav>
        )}
      </header>

      {/* Bottom Bar for Student (<md) and Supporter (<xl / 1280px) */}
      {useUnifiedNav && (
        <nav
          aria-label={isSupporter ? 'Supporter navigation' : 'Student mobile navigation'}
          className={`${
            isSupporter ? 'xl:hidden grid-cols-4' : 'md:hidden grid-cols-3'
          } fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card px-2 py-1.5 grid gap-1 shadow-[0_-1px_4px_rgba(23,32,29,0.06)]`}
        >
          {roleNavItems.map((item) => (
            <Link
              key={item.key}
              to={item.to}
              aria-current={item.active ? 'page' : undefined}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-[10px] text-[11px] font-medium px-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                item.active ? 'bg-soft text-primary font-semibold' : 'text-muted'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-full">{item.label}</span>
            </Link>
          ))}
        </nav>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4">{children}</main>
      <ChatWidget />

      {/* Footer */}
      <footer className="bg-[#0B3B31] text-[#F7F9F8] mt-20">
        <div className="max-w-6xl mx-auto px-4 pt-12 pb-24 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Column 1: Brand */}
            <div className="space-y-2.5">
              <Link
                to="/"
                className="inline-flex items-center gap-2 font-bold text-lg text-[#F7F9F8] rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F7F9F8]"
              >
                <ShieldCheck className="w-6 h-6 text-accent shrink-0" />
                <span>Alo Zatra</span>
              </Link>
              <p className="text-sm text-[#DCE6E2] leading-relaxed">
                {lang === 'bn' ? 'প্রতিটি শিশু স্কুলে যাক।' : 'Every child should go to school.'}
              </p>
            </div>

            {/* Column 2: Role-aware Links */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-semibold text-[#F7F9F8]">
                {lang === 'bn' ? 'প্রয়োজনীয় লিংক' : 'Links'}
              </h3>
              <ul className="flex flex-col gap-2 text-sm text-[#DCE6E2]">
                {user?.role !== 'family' && (
                  <li>
                    <Link
                      to="/cases"
                      className="hover:text-white hover:underline rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F7F9F8]"
                    >
                      {lang === 'bn' ? 'কেসসমূহ' : 'Cases'}
                    </Link>
                  </li>
                )}
                <li>
                  <Link
                    to="/how-it-works"
                    className="hover:text-white hover:underline rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F7F9F8]"
                  >
                    {lang === 'bn' ? 'কীভাবে কাজ করে' : 'How it works'}
                  </Link>
                </li>
                {user?.role !== 'supporter' && (
                  <li>
                    <Link
                      to="/report"
                      className="hover:text-white hover:underline rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F7F9F8]"
                    >
                      {lang === 'bn' ? 'শিশুর খবর দিন' : 'Report a child'}
                    </Link>
                  </li>
                )}
                <li>
                  <Link
                    to="/docs"
                    className="hover:text-white hover:underline rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F7F9F8]"
                  >
                    Docs
                  </Link>
                </li>
              </ul>
            </div>

            {/* Column 3: Child Safety */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-semibold text-[#F7F9F8]">
                {lang === 'bn' ? 'শিশুর নিরাপত্তা' : 'Child Safety'}
              </h3>
              <p className="text-sm text-[#DCE6E2] leading-relaxed">
                {lang === 'bn'
                  ? 'শিশুর ব্যক্তিগত তথ্য শুধু অ্যাডমিনের অনুমোদনের পরই শেয়ার করা হয়।'
                  : 'Private details are shared only after admin approval.'}
              </p>
            </div>
          </div>

          <div className="border-t border-white/20 pt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#DCE6E2]">
            <p>SEU CS Spark 2026 • Domain B • SDG 10 (Target 10.2)</p>
            <p>{lang === 'bn' ? 'ডেমো ডেটা কৃত্রিম' : 'Demo data is synthetic'}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
