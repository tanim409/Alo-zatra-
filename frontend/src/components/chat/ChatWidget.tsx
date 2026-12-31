import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  CalendarCheck2,
  Check,
  ClipboardList,
  FilePlus2,
  FileText,
  HeartHandshake,
  LayoutList,
  Loader2,
  MessageCircle,
  Send,
  ShieldCheck,
  Volume2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';

interface ChatMsg {
  id: string;
  sender: 'user' | 'assistant';
  content: string;
  blocked?: boolean;
  created_at?: string;
}

interface PendingAction {
  id: string;
  action_type: string;
  summary: string;
  status: string;
  expires_at: string;
}

interface HistoryResponse {
  conversation_id: string | null;
  messages: ChatMsg[];
  pending_actions: PendingAction[];
}

interface PostResponse {
  conversation_id: string;
  reply: string;
  blocked: boolean;
  pending_actions: PendingAction[];
}

export function ChatWidget() {
  const { user } = useAuth();
  const { highContrast, largeText } = useApp();

  const [open, setOpen] = useState(false);
  const [chatLang, setChatLang] = useState<'bn' | 'en'>('bn');
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [pendingActions, setPendingActions] = useState<PendingAction[]>([]);
  const [input, setInput] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isBn = chatLang === 'bn';

  useEffect(() => {
    if (!user || !open) return;
    setLoadingHistory(true);
    setError(null);
    apiFetch<HistoryResponse>('/api/chat/messages')
      .then((res) => {
        setMessages(res.messages);
        setPendingActions(res.pending_actions);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load chat');
      })
      .finally(() => setLoadingHistory(false));
  }, [user?.id, open]);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      inputRef.current?.focus();
    }
  }, [open, messages.length, pendingActions.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const suggestionsByRole: Record<
    string,
    { bn: string; en: string; icon: ReactNode }[]
  > = {
    family: [
      {
        bn: 'আমার আবেদন কোন পর্যায়ে আছে?',
        en: 'What stage is my application at?',
        icon: <ClipboardList className="w-4 h-4 shrink-0 text-primary" />,
      },
      {
        bn: 'আবেদন করতে কী কী কাগজ লাগে?',
        en: 'What documents are needed to apply?',
        icon: <FileText className="w-4 h-4 shrink-0 text-primary" />,
      },
      {
        bn: 'নতুন আবেদন কীভাবে করব?',
        en: 'How do I start a new application?',
        icon: <FilePlus2 className="w-4 h-4 shrink-0 text-primary" />,
      },
    ],
    supporter: [
      {
        bn: 'কোন কোন শিশু সহায়তার অপেক্ষায় আছে?',
        en: 'Which children are waiting for support?',
        icon: <HeartHandshake className="w-4 h-4 shrink-0 text-primary" />,
      },
      {
        bn: 'আমার দায়িত্বের আবেদনগুলোর অবস্থা কী?',
        en: 'What is the status of my requests?',
        icon: <ClipboardList className="w-4 h-4 shrink-0 text-primary" />,
      },
      {
        bn: 'আমার দায়িত্বপ্রাপ্ত শিশুদের উপস্থিতি কেমন?',
        en: 'How is the attendance of my children?',
        icon: <CalendarCheck2 className="w-4 h-4 shrink-0 text-primary" />,
      },
    ],
    admin: [
      {
        bn: 'পেন্ডিং কিউগুলোতে কয়টি কাজ বাকি আছে?',
        en: 'How many items are in pending queues?',
        icon: <LayoutList className="w-4 h-4 shrink-0 text-primary" />,
      },
      {
        bn: 'যাচাইয়ের অপেক্ষায় থাকা কেসগুলো কী কী?',
        en: 'Which cases are waiting for verification?',
        icon: <ShieldCheck className="w-4 h-4 shrink-0 text-primary" />,
      },
      {
        bn: '৭৫%-এর কম উপস্থিতি কোন কেসগুলোতে?',
        en: 'Which cases have attendance below 75%?',
        icon: <AlertTriangle className="w-4 h-4 shrink-0 text-primary" />,
      },
    ],
  };

  const activeSuggestions = suggestionsByRole[user?.role || 'family'] || suggestionsByRole.family;

  const speakText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = isBn ? 'bn-BD' : 'en-US';
    window.speechSynthesis.speak(utter);
  };

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || sending) return;
    if (content.length > 500) {
      setError(
        isBn
          ? 'বার্তা ৫০০ অক্ষরের মধ্যে রাখুন।'
          : 'Keep your message under 500 characters.'
      );
      return;
    }

    setError(null);
    if (!textToSend) setInput('');
    const optimisticId = `tmp-${Date.now()}`;
    setMessages((prev) => [...prev, { id: optimisticId, sender: 'user', content }]);
    setSending(true);
    try {
      const res = await apiFetch<PostResponse>('/api/chat/messages', {
        method: 'POST',
        body: JSON.stringify({ message: content, lang: chatLang }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          sender: 'assistant',
          content: res.reply,
          blocked: res.blocked,
        },
      ]);
      if (res.pending_actions?.length) {
        setPendingActions((prev) => [...res.pending_actions, ...prev]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isBn
          ? 'সহায়ক সাময়িকভাবে অনুপলব্ধ। অ্যাপের অন্যান্য অংশ স্বাভাবিকভাবে কাজ করছে।'
          : 'Assistant is temporarily unavailable. Other pages keep working.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleAction = async (actionId: string, decision: 'confirm' | 'cancel') => {
    setActionBusyId(actionId);
    setError(null);
    try {
      const res = await apiFetch<{ id: string; status: string; summary: string }>(
        `/api/chat/actions/${actionId}/${decision}`,
        { method: 'POST' }
      );
      setPendingActions((prev) => prev.filter((a) => a.id !== actionId));
      setMessages((prev) => [
        ...prev,
        {
          id: `act-${Date.now()}`,
          sender: 'assistant',
          content:
            res.status === 'confirmed'
              ? isBn
                ? `সম্পন্ন হয়েছে: ${res.summary}`
                : `Confirmed: ${res.summary}`
              : isBn
              ? `বাতিল করা হয়েছে: ${res.summary}`
              : `Cancelled: ${res.summary}`,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setActionBusyId(null);
    }
  };

  const surfaceClass = highContrast
    ? 'bg-black text-white border-white'
    : 'bg-card text-[#17201D] border-border';

  const welcomeText = isBn
    ? 'আসসালামু আলাইকুম / নমস্কার! আমি কীভাবে সাহায্য করতে পারি?'
    : 'Hello! How can I help you today?';

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={isBn ? 'আলো যাত্রা সহায়ক খুলুন' : 'Open Alo Zatra Helper'}
          className="fixed bottom-20 md:bottom-6 right-5 z-40 touch-target inline-flex items-center gap-2 px-4 py-3 rounded-full bg-primary text-white shadow-lg hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition font-['Hind_Siliguri',sans-serif]"
        >
          <MessageCircle className="w-5 h-5" />
          <span className="text-[15px] font-semibold">
            {isBn ? 'সহায়ক' : 'Helper'}
          </span>
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-modal="true"
          aria-label={isBn ? 'আলো যাত্রা সহায়ক' : 'Alo Zatra Helper'}
          className={`fixed inset-0 sm:inset-auto sm:bottom-6 sm:right-6 sm:w-[400px] sm:h-[600px] sm:rounded-2xl border shadow-2xl z-50 flex flex-col overflow-hidden font-['Hind_Siliguri',sans-serif] ${surfaceClass}`}
        >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-border bg-primary text-white flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="font-bold text-[17px] leading-snug">
                {isBn ? 'আলো যাত্রা সহায়ক' : 'Alo Zatra Helper'}
              </h2>
              <p className="text-[14px] leading-snug text-white/95">
                {isBn
                  ? 'AI ভুল করতে পারে। ব্যক্তিগত তথ্য দেবেন না।'
                  : 'AI can make mistakes. Do not share private info.'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setChatLang((l) => (l === 'bn' ? 'en' : 'bn'))}
                className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-[14px] font-semibold"
                aria-label="Toggle chat language"
              >
                {isBn ? 'EN' : 'বাং'}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={isBn ? 'চ্যাট বন্ধ করুন' : 'Close chat'}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Message area (welcome bubble + stacked suggestions + messages) */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-bg">
            {!user ? (
              <div className="space-y-4 py-4">
                <div
                  className={`max-w-[90%] px-4 py-3 rounded-2xl rounded-bl-sm border ${
                    largeText ? 'text-[18px]' : 'text-[16px]'
                  } leading-[1.7] ${
                    highContrast
                      ? 'bg-neutral-900 text-white border-white'
                      : 'bg-card text-[#17201D] border-border shadow-[0_1px_2px_rgba(23,32,29,0.05)]'
                  }`}
                >
                  <p>{welcomeText}</p>
                </div>
                <div className="p-4 rounded-2xl border border-primary/30 bg-soft/60 text-center space-y-3">
                  <p className="text-[15px] font-medium text-[#17201D]">
                    {isBn
                      ? 'সহায়ক ব্যবহার করতে অনুগ্রহ করে লগইন করুন।'
                      : 'Please log in to use the assistant.'}
                  </p>
                  <Link
                    to="/login"
                    onClick={() => setOpen(false)}
                    className="touch-target inline-flex items-center justify-center w-full px-4 py-2.5 rounded-[10px] bg-primary text-white text-sm font-semibold hover:bg-primary-hover transition"
                  >
                    {isBn ? 'লগইন করুন' : 'Log in'}
                  </Link>
                </div>
              </div>
            ) : loadingHistory ? (
              <div className="flex items-center gap-2 text-[14px] text-[#2A3531] py-4">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isBn ? 'লোড হচ্ছে...' : 'Loading...'}</span>
              </div>
            ) : (
              <>
                {messages.length === 0 && (
                  <div className="space-y-3">
                    {/* Welcome bubble */}
                    <div className="flex items-start">
                      <div
                        className={`max-w-[90%] px-4 py-3 rounded-2xl rounded-bl-sm border ${
                          largeText ? 'text-[18px]' : 'text-[16px]'
                        } leading-[1.7] ${
                          highContrast
                            ? 'bg-neutral-900 text-white border-white'
                            : 'bg-card text-[#17201D] border-border shadow-[0_1px_2px_rgba(23,32,29,0.05)]'
                        }`}
                      >
                        <p>{welcomeText}</p>
                        <button
                          type="button"
                          onClick={() => speakText(welcomeText)}
                          aria-label={isBn ? 'শুনুন' : 'Listen'}
                          className="mt-1.5 inline-flex items-center gap-1 text-[14px] font-medium text-primary underline"
                        >
                          <Volume2 className="w-4 h-4" />
                          <span>{isBn ? 'শুনুন' : 'Listen'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Full-width stacked suggestion buttons with icons inside message area */}
                    <div className="space-y-2 pt-1">
                      {activeSuggestions.map((s, idx) => {
                        const label = isBn ? s.bn : s.en;
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={sending}
                            onClick={() => void sendMessage(label)}
                            className={`w-full touch-target px-3.5 py-2.5 rounded-xl border text-[14px] leading-[1.5] font-medium text-left flex items-center gap-2.5 transition disabled:opacity-50 ${
                              highContrast
                                ? 'bg-neutral-900 text-white border-white hover:bg-neutral-800'
                                : 'bg-card text-[#17201D] border-border hover:border-primary hover:bg-soft/40 shadow-[0_1px_2px_rgba(23,32,29,0.04)]'
                            }`}
                          >
                            {s.icon}
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${
                      m.sender === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[88%] px-4 py-3 rounded-2xl whitespace-pre-wrap ${
                        largeText ? 'text-[18px]' : 'text-[16px]'
                      } leading-[1.7] ${
                        m.sender === 'user'
                          ? 'bg-primary text-white rounded-br-sm'
                          : highContrast
                          ? 'bg-neutral-900 text-white border border-white rounded-bl-sm'
                          : 'bg-card text-[#17201D] border border-border rounded-bl-sm shadow-[0_1px_2px_rgba(23,32,29,0.05)]'
                      }`}
                    >
                      <p>{m.content}</p>
                      {m.sender === 'assistant' && (
                        <button
                          type="button"
                          onClick={() => speakText(m.content)}
                          aria-label={isBn ? 'শুনুন' : 'Listen'}
                          className={`mt-1.5 inline-flex items-center gap-1 text-[14px] font-medium underline ${
                            highContrast ? 'text-white' : 'text-primary'
                          }`}
                        >
                          <Volume2 className="w-4 h-4" />
                          <span>{isBn ? 'শুনুন' : 'Listen'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </>
            )}

            {/* Confirmation cards */}
            {pendingActions.map((act) => (
              <div
                key={act.id}
                className="p-4 rounded-2xl border border-primary/40 bg-soft/70 space-y-2.5"
              >
                <p className="text-[14px] font-bold text-primary">
                  {isBn ? 'নিশ্চিতকরণ প্রয়োজন' : 'Confirmation required'}
                </p>
                <p className="text-[15px] leading-[1.6] text-[#17201D]">{act.summary}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={actionBusyId === act.id}
                    onClick={() => void handleAction(act.id, 'confirm')}
                    className="touch-target inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-primary text-white text-[14px] font-semibold hover:bg-primary-hover disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    <span>{isBn ? 'নিশ্চিত করুন' : 'Confirm'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={actionBusyId === act.id}
                    onClick={() => void handleAction(act.id, 'cancel')}
                    className="touch-target px-3.5 py-2 rounded-[10px] border border-border bg-card text-[#17201D] text-[14px] font-semibold hover:bg-bg disabled:opacity-60"
                  >
                    {isBn ? 'বাতিল' : 'Cancel'}
                  </button>
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex items-center gap-2 text-[14px] text-[#2A3531]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isBn ? 'উত্তর তৈরি হচ্ছে...' : 'Thinking...'}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-[#F5C2C2] bg-[#FDECEC] text-[#8F2424] text-[14px] leading-[1.5] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {/* Input (only when logged in) */}
          {user && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="p-3 border-t border-border bg-card flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              maxLength={500}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isBn ? 'আপনার প্রশ্ন লিখুন…' : 'Type your question…'}
              aria-label={isBn ? 'আপনার প্রশ্ন লিখুন…' : 'Type your question…'}
              className={`touch-target flex-1 px-3.5 py-2.5 rounded-[10px] border border-border bg-bg text-[15px] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                highContrast ? 'text-white bg-neutral-900 placeholder:text-neutral-300' : 'text-[#17201D] placeholder:text-[#4A5550]'
              }`}
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label={isBn ? 'পাঠান' : 'Send'}
              className="touch-target px-3.5 py-2.5 rounded-[10px] bg-primary text-white hover:bg-primary-hover disabled:opacity-50 transition"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
          )}
        </section>
      )}
    </>
  );
}
