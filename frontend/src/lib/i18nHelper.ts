import type { Lang } from '../i18n/translations';

/**
 * Translates known backend notification titles (stored in Bangla or English)
 * so English mode never leaks Bangla UI strings and Bangla mode never leaks English UI strings.
 */
const NOTIF_TITLE_MAP: Record<string, { bn: string; en: string }> = {
  'নতুন আবেদন': { bn: 'নতুন আবেদন', en: 'New application' },
  'আপনার আবেদন জমা হয়েছে': { bn: 'আপনার আবেদন জমা হয়েছে', en: 'Your application was submitted' },
  'আবেদন যাচাই হয়েছে': { bn: 'আবেদন যাচাই হয়েছে', en: 'Application verified' },
  'আবেদন প্রত্যাখ্যান করা হয়েছে': { bn: 'আবেদন প্রত্যাখ্যান করা হয়েছে', en: 'Application rejected' },
  'নতুন অনুরোধ': { bn: 'নতুন অনুরোধ', en: 'New responsibility request' },
  'আপনার অনুরোধ জমা হয়েছে': { bn: 'আপনার অনুরোধ জমা হয়েছে', en: 'Your request was submitted' },
  'দায়িত্ব অনুমোদিত হয়েছে': { bn: 'দায়িত্ব অনুমোদিত হয়েছে', en: 'Responsibility approved' },
  'সহায়তাকারী নির্ধারিত হয়েছে': { bn: 'সহায়তাকারী নির্ধারিত হয়েছে', en: 'Supporter assigned' },
  'অনুরোধ প্রত্যাখ্যান করা হয়েছে': { bn: 'অনুরোধ প্রত্যাখ্যান করা হয়েছে', en: 'Request declined' },
  'নতুন বার্তা': { bn: 'নতুন বার্তা', en: 'New message' },
  'বার্তার উত্তর এসেছে': { bn: 'বার্তার উত্তর এসেছে', en: 'Reply received' },
};

const ERROR_MESSAGE_MAP: Record<string, { bn: string; en: string }> = {
  'ইমেইল অথবা পাসওয়ার্ড ভুল হয়েছে।': {
    bn: 'ইমেইল অথবা পাসওয়ার্ড ভুল হয়েছে।',
    en: 'Invalid email or password.',
  },
  'এই ইমেইলটি আগে থেকেই নিবন্ধিত আছে।': {
    bn: 'এই ইমেইলটি আগে থেকেই নিবন্ধিত আছে।',
    en: 'This email is already registered.',
  },
  'আপনার অ্যাকাউন্টটি স্থগিত করা হয়েছে।': {
    bn: 'আপনার অ্যাকাউন্টটি স্থগিত করা হয়েছে।',
    en: 'Your account has been suspended.',
  },
  'অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে। ১৫ মিনিট পরে আবার চেষ্টা করুন।': {
    bn: 'অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে। ১৫ মিনিট পরে আবার চেষ্টা করুন।',
    en: 'Too many failed login attempts. Please try again in 15 minutes.',
  },
  'এক ঘণ্টায় সর্বোচ্চ ৩টি অ্যাকাউন্ট তৈরি করা যাবে। পরে আবার চেষ্টা করুন।': {
    bn: 'এক ঘণ্টায় সর্বোচ্চ ৩টি অ্যাকাউন্ট তৈরি করা যাবে। পরে আবার চেষ্টা করুন।',
    en: 'Maximum 3 accounts can be created per hour. Please try again later.',
  },
  'গুগল লগইনের অনেক চেষ্টা হয়েছে। ১ মিনিট পরে আবার চেষ্টা করুন।': {
    bn: 'গুগল লগইনের অনেক চেষ্টা হয়েছে। ১ মিনিট পরে আবার চেষ্টা করুন।',
    en: 'Too many Google sign-in attempts. Please try again in 1 minute.',
  },
  'ডেমো লগইনের সীমা অতিক্রম হয়েছে। ১ মিনিট পরে আবার চেষ্টা করুন।': {
    bn: 'ডেমো লগইনের সীমা অতিক্রম হয়েছে। ১ মিনিট পরে আবার চেষ্টা করুন।',
    en: 'Demo login limit reached. Please try again in 1 minute.',
  },
  'গুগল টোকেনটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে।': {
    bn: 'গুগল টোকেনটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে।',
    en: 'Invalid or expired Google token.',
  },
  'গুগলের মাধ্যমে অ্যাডমিন অ্যাকাউন্ট লিংক করা যাবে না।': {
    bn: 'গুগলের মাধ্যমে অ্যাডমিন অ্যাকাউন্ট লিংক করা যাবে না।',
    en: 'Admin accounts cannot be linked through Google.',
  },
  'গুগলের মাধ্যমে অ্যাডমিন অ্যাকাউন্টে লগইন করা যাবে না।': {
    bn: 'গুগলের মাধ্যমে অ্যাডমিন অ্যাকাউন্টে লগইন করা যাবে না।',
    en: 'Admin accounts cannot sign in through Google.',
  },
  'আগে লগইন বা রেজিস্টার করুন, অথবা ডেমো অ্যাকাউন্ট ব্যবহার করুন।': {
    bn: 'আগে লগইন বা রেজিস্টার করুন, অথবা ডেমো অ্যাকাউন্ট ব্যবহার করুন।',
    en: 'Please log in or register first, or use a demo account.',
  },
  'এই কাজটি আপনার অ্যাকাউন্টের জন্য নয়।': {
    bn: 'এই কাজটি আপনার অ্যাকাউন্টের জন্য নয়।',
    en: 'This action is not available for your account.',
  },
};

export function translateNotificationTitle(title: string, lang: Lang): string {
  const entry = NOTIF_TITLE_MAP[title.trim()];
  if (entry) return entry[lang];
  return title;
}

export function translateBackendMessage(msg: string, lang: Lang): string {
  const entry = ERROR_MESSAGE_MAP[msg.trim()];
  if (entry) return entry[lang];
  return msg;
}
