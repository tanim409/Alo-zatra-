import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Contrast, Menu, ShieldCheck, Type, X } from 'lucide-react';
import { ChatWidget } from './chat/ChatWidget';
import { NotificationBell } from './NotificationBell';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

export function Layout({ children }: { children: React.ReactNode }) {
  const { t, lang, toggleLang, highContrast, toggleHighContrast, largeText, toggleLargeText } =
    useApp();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);

  const roleBadgeLabel =
    user?.role === 'admin'
      ? lang === 'bn'
        ? 'অ্যাডমিন'
        : 'Admin'
      : user?.role === 'supporter'
      ? lang === 'bn'
        ? 'সহায়তাকারী প্রোফাইল'
        : 'Supporter Profile'
      : lang === 'bn'
      ? 'শিক্ষার্থী প্রোফাইল'
      : 'Student Profile';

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
          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            {user?.role !== 'family' && (
              <Link
                to="/cases"
                className="touch-target px-3 py-2 rounded-[10px] text-sm font-medium hover:bg-soft hover:text-primary transition inline-flex items-center"
              >
                {t.navCases}
              </Link>
            )}
            {!user && (
              <a
                href="/#how-it-works"
                className="touch-target px-3 py-2 rounded-[10px] text-sm font-medium hover:bg-soft hover:text-primary transition inline-flex items-center"
              >
                {t.navHowItWorks}
              </a>
            )}
            {user && (
              <Link
                to={user.role === 'admin' ? '/admin' : '/dashboard'}
                className="touch-target px-3 py-2 rounded-[10px] text-sm font-medium hover:bg-soft hover:text-primary transition inline-flex items-center"
              >
                {user.role === 'admin' ? 'Admin' : t.navDashboard}
              </Link>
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
            ) : (
              <Link
                to="/login"
                className="touch-target inline-flex items-center px-4 py-2 rounded-[10px] bg-primary text-white text-sm font-medium hover:bg-primary-hover transition"
              >
                {t.navLogin}
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              className="md:hidden touch-target p-2 rounded-[10px] border border-border bg-card inline-flex items-center justify-center"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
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

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4">{children}</main>
      <ChatWidget />

      {/* Footer */}
      <footer className="border-t border-border bg-card mt-20">
        <div className="max-w-6xl mx-auto px-4 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-muted">
          <div>
            <p className="font-semibold text-text">{t.brand}</p>
            <p>{t.footerSdg}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/docs" className="underline hover:text-primary">
              {t.navDocs}
            </Link>
            <span>•</span>
            <span>{t.footerSynthetic}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
