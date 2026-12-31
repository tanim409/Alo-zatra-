import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Contrast, Menu, ShieldCheck, Type, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { NotificationItem } from '../types';

export function Layout({ children }: { children: React.ReactNode }) {
  const { t, lang, toggleLang, highContrast, toggleHighContrast, largeText, toggleLargeText } =
    useApp();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }
    apiFetch<NotificationItem[]>('/notifications')
      .then(setNotifications)
      .catch(() => setNotifications([]));
  }, [user]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markRead = async (id: string) => {
    try {
      const updated = await apiFetch<NotificationItem>(`/notifications/${id}/read`, {
        method: 'POST',
      });
      setNotifications((prev) => prev.map((n) => (n.id === id ? updated : n)));
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-xs">
        <div className="max-w-6xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="touch-target inline-flex items-center gap-2 font-bold text-lg text-[var(--primary)]"
          >
            <ShieldCheck className="w-6 h-6 text-[var(--accent)]" />
            <span>{t.brand}</span>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            <Link
              to="/cases"
              className="touch-target px-3 py-2 rounded-xl text-sm font-medium hover:bg-[var(--surface)] transition inline-flex items-center"
            >
              {t.navCases}
            </Link>
            <a
              href="/#how-it-works"
              className="touch-target px-3 py-2 rounded-xl text-sm font-medium hover:bg-[var(--surface)] transition inline-flex items-center"
            >
              {t.navHowItWorks}
            </a>
            <Link
              to="/report-child"
              className="touch-target px-3 py-2 rounded-xl text-sm font-medium hover:bg-[var(--surface)] transition inline-flex items-center"
            >
              {t.navReportChild}
            </Link>
            {user && (
              <Link
                to="/dashboard"
                className="touch-target px-3 py-2 rounded-xl text-sm font-medium hover:bg-[var(--surface)] transition inline-flex items-center"
              >
                {t.navDashboard}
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
              className={`touch-target px-2.5 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1 transition ${
                highContrast
                  ? 'bg-[var(--primary)] text-[#FAF8F3] border-[var(--primary)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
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
              className={`touch-target px-2.5 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1 transition ${
                largeText
                  ? 'bg-[var(--primary)] text-[#FAF8F3] border-[var(--primary)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
              }`}
            >
              <Type className="w-4 h-4" />
              <span className="sr-only">{t.largeText}</span>
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className="touch-target px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold hover:border-[var(--accent)] transition"
            >
              {lang === 'bn' ? 'EN' : 'বাং'}
            </button>

            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="Notifications"
                  className="touch-target relative px-2.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] inline-flex items-center justify-center"
                >
                  <Bell className="w-4 h-4 text-[var(--primary)]" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[var(--primary)] text-[#FAF8F3] text-[11px] font-bold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] shadow-md p-3 z-50">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-semibold">Notifications</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-[var(--muted)]"
                      >
                        Close
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-[var(--muted)] py-3">No notifications yet.</p>
                    ) : (
                      <ul className="space-y-2">
                        {notifications.map((n) => (
                          <li
                            key={n.id}
                            className={`p-2.5 rounded-lg border text-xs ${
                              n.is_read
                                ? 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                                : 'border-[var(--accent)] bg-[var(--surface)] text-[var(--text)]'
                            }`}
                          >
                            <p className="font-semibold mb-0.5">{n.title}</p>
                            <p className="mb-1.5">{n.message}</p>
                            {!n.is_read && (
                              <button
                                type="button"
                                onClick={() => void markRead(n.id)}
                                className="text-[var(--primary)] underline font-medium"
                              >
                                Mark read
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}

            {user ? (
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="hidden sm:inline-flex touch-target items-center px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-medium hover:border-[var(--accent)] transition"
              >
                {t.navLogout}
              </button>
            ) : (
              <Link
                to="/login"
                className="touch-target inline-flex items-center px-4 py-2 rounded-xl bg-[var(--primary)] text-[#FAF8F3] text-sm font-medium hover:bg-[var(--primary-hover)] transition"
              >
                {t.navLogin}
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              className="md:hidden touch-target p-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] inline-flex items-center justify-center"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        {menuOpen && (
          <nav className="md:hidden border-t border-[var(--border)] bg-[var(--bg)] px-4 py-3 flex flex-col gap-1">
            <Link
              to="/cases"
              onClick={() => setMenuOpen(false)}
              className="touch-target px-3 py-2 rounded-xl text-sm font-medium hover:bg-[var(--surface)] flex items-center"
            >
              {t.navCases}
            </Link>
            <a
              href="/#how-it-works"
              onClick={() => setMenuOpen(false)}
              className="touch-target px-3 py-2 rounded-xl text-sm font-medium hover:bg-[var(--surface)] flex items-center"
            >
              {t.navHowItWorks}
            </a>
            <Link
              to="/report-child"
              onClick={() => setMenuOpen(false)}
              className="touch-target px-3 py-2 rounded-xl text-sm font-medium hover:bg-[var(--surface)] flex items-center"
            >
              {t.navReportChild}
            </Link>
            <Link
              to="/apply"
              onClick={() => setMenuOpen(false)}
              className="touch-target px-3 py-2 rounded-xl text-sm font-medium hover:bg-[var(--surface)] flex items-center"
            >
              {t.navApply}
            </Link>
            {user && (
              <>
                <Link
                  to="/dashboard"
                  onClick={() => setMenuOpen(false)}
                  className="touch-target px-3 py-2 rounded-xl text-sm font-medium hover:bg-[var(--surface)] flex items-center"
                >
                  {t.navDashboard}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMenuOpen(false);
                    navigate('/');
                  }}
                  className="touch-target text-left px-3 py-2 rounded-xl text-sm font-medium hover:bg-[var(--surface)]"
                >
                  {t.navLogout}
                </button>
              </>
            )}
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="border-t border-[var(--border)] bg-[var(--surface)] mt-16">
        <div className="max-w-6xl mx-auto px-4 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-[var(--muted)]">
          <div>
            <p className="font-semibold text-[var(--text)]">{t.brand}</p>
            <p>{t.footerSdg}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/docs" className="underline hover:text-[var(--primary)]">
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
