import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch, API_URL, getStoredToken } from '../lib/api';
import { formatDhakaDateTime } from '../lib/date';
import { formatDigits } from '../lib/format';
import { translateNotificationTitle } from '../lib/i18nHelper';
import type { NotificationItem } from '../types';

interface PaginatedNotifs {
  items: NotificationItem[];
  total: number;
  unread_count: number;
  has_more: boolean;
}

export function NotificationBell() {
  const { t, lang } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isBn = lang === 'bn';

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<NotificationItem | null>(null);

  const lastSeenRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((item: NotificationItem) => {
    setToast(item);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 5000);
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<PaginatedNotifs>('/api/notifications?limit=30&offset=0');
      setItems(data.items);
      setUnreadCount(data.unread_count);
      if (data.items.length > 0) {
        lastSeenRef.current = data.items[0].created_at;
      }
    } catch {
      // Fallback safely if endpoint unavailable
    }
  }, [user?.id]);

  // Fetch-based SSE streaming so JWT stays in Authorization header
  useEffect(() => {
    if (!user) {
      setItems([]);
      setUnreadCount(0);
      return;
    }

    let cancelled = false;
    let attempt = 0;
    let controller: AbortController | null = null;
    let retryTimer: number | null = null;

    void fetchNotifications();

    const connect = async () => {
      if (cancelled) return;
      const token = getStoredToken();
      if (!token) return;
      controller = new AbortController();
      const sinceParam = lastSeenRef.current
        ? `?since=${encodeURIComponent(lastSeenRef.current)}`
        : '';

      try {
        const res = await fetch(`${API_URL}/api/notifications/stream${sinceParam}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) throw new Error('SSE unavailable');

        attempt = 0;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';
          for (const block of blocks) {
            const dataLine = block
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!dataLine) continue;
            try {
              const incoming = JSON.parse(dataLine.slice(6)) as NotificationItem;
              lastSeenRef.current = incoming.created_at;
              setItems((prev) => {
                if (prev.some((x) => x.id === incoming.id)) return prev;
                setUnreadCount((c) => c + (incoming.is_read ? 0 : 1));
                showToast(incoming);
                return [incoming, ...prev];
              });
            } catch {
              // ignore malformed event
            }
          }
        }
      } catch {
        // will reconnect with backoff
      }

      if (!cancelled) {
        attempt += 1;
        const delay = Math.min(30000, 1000 * Math.pow(2, attempt - 1));
        retryTimer = window.setTimeout(() => {
          void fetchNotifications();
          void connect();
        }, delay);
      }
    };

    void connect();

    // Poll every 10s as a guaranteed fallback so bell count updates within 10s without reload
    const pollTimer = window.setInterval(() => {
      void fetchNotifications();
    }, 10000);

    return () => {
      cancelled = true;
      controller?.abort();
      window.clearInterval(pollTimer);
      if (retryTimer) window.clearTimeout(retryTimer);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [user?.id, fetchNotifications, showToast]);

  const markRead = async (n: NotificationItem) => {
    try {
      if (!n.is_read) {
        const updated = await apiFetch<NotificationItem>(`/api/notifications/${n.id}/read`, {
          method: 'POST',
        });
        setItems((prev) => prev.map((x) => (x.id === n.id ? updated : x)));
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      if (n.case_code) {
        setOpen(false);
        navigate(`/cases/${n.case_code}`);
      }
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const { todayItems, earlierItems } = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const today: NotificationItem[] = [];
    const earlier: NotificationItem[] = [];
    for (const item of items) {
      if (new Date(item.created_at) >= startOfToday) today.push(item);
      else earlier.push(item);
    }
    return { todayItems: today, earlierItems: earlier };
  }, [items]);

  if (!user) return null;

  const renderGroup = (title: string, list: NotificationItem[]) => {
    if (list.length === 0) return null;
    return (
      <div className="space-y-1.5">
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted px-1 pt-1">
          {title}
        </p>
        {list.map((n) => (
          <button
            key={n.id}
            type="button"
            onClick={() => void markRead(n)}
            className={`w-full text-left p-2.5 rounded-xl border text-xs transition ${
              n.is_read
                ? 'border-border bg-bg text-muted hover:bg-soft/30'
                : 'border-primary/35 bg-soft text-text hover:bg-soft/80'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold leading-snug">{translateNotificationTitle(n.title, lang)}</p>
              {!n.is_read && (
                <span className="w-2 h-2 rounded-full bg-primary shrink-0 mt-1" />
              )}
            </div>
            <p className="mt-0.5 leading-snug">{n.message}</p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted">
              {n.case_code ? (
                <span className="font-mono">
                  {isBn ? `রেফারেন্স নং: ${n.case_code}` : `Ref: ${n.case_code}`}
                </span>
              ) : (
                <span />
              )}
              <span>{formatDhakaDateTime(n.created_at, lang)}</span>
            </div>
          </button>
        ))}
      </div>
    );
  };

  return (
    <>
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            if (!open) void fetchNotifications();
          }}
          aria-label={isBn ? 'নোটিফিকেশন' : 'Notifications'}
          className="touch-target relative px-2.5 py-2 rounded-[10px] border border-border bg-card hover:bg-soft inline-flex items-center justify-center transition"
        >
          <Bell className="w-4 h-4 text-primary" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-primary text-white text-[11px] font-bold flex items-center justify-center">
              {unreadCount > 99 ? `${formatDigits(99, lang)}+` : formatDigits(unreadCount, lang)}
            </span>
          )}
        </button>

        {open && (
          <div className="absolute right-0 mt-2 w-80 sm:w-96 max-h-[28rem] overflow-y-auto rounded-2xl border border-border bg-card shadow-xl p-3 z-50 space-y-2.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-border">
              <span className="text-sm font-bold">
                {t.notificationsTitle}
              </span>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllRead()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>{t.markAllRead}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close notifications"
                  className="text-xs text-muted hover:text-text"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {items.length === 0 ? (
              <p className="text-xs text-muted py-4 text-center">
                {isBn ? 'এখনো কোনো নোটিফিকেশন নেই।' : 'No notifications yet.'}
              </p>
            ) : (
              <div className="space-y-3">
                {renderGroup(isBn ? 'আজ' : 'Today', todayItems)}
                {renderGroup(isBn ? 'আগে' : 'Earlier', earlierItems)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Real-time toast */}
      {toast && (
        <div
          role="status"
          className="fixed top-20 right-4 z-50 w-80 p-3.5 rounded-2xl border border-primary/40 bg-card shadow-xl text-xs space-y-1"
        >
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const target = toast;
                setToast(null);
                void markRead(target);
              }}
              className="text-left space-y-0.5 flex-1"
            >
              <p className="font-bold text-primary">{translateNotificationTitle(toast.title, lang)}</p>
              <p className="text-text line-clamp-2">{toast.message}</p>
            </button>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="text-muted hover:text-text"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
