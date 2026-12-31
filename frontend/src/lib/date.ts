const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

const BN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

function toBnDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

function getBnPeriod(hour24: number): string {
  if (hour24 >= 4 && hour24 < 6) return 'ভোর';
  if (hour24 >= 6 && hour24 < 12) return 'সকাল';
  if (hour24 >= 12 && hour24 < 16) return 'দুপুর';
  if (hour24 >= 16 && hour24 < 18) return 'বিকেল';
  if (hour24 >= 18 && hour24 < 20) return 'সন্ধ্যা';
  return 'রাত';
}

function parseUtcDate(value: string): Date | null {
  if (!value) return null;
  // If ISO string has no timezone indicator, treat it as UTC
  const hasTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(value);
  const normalized = hasTz ? value : `${value}Z`;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Format a UTC ISO timestamp in Asia/Dhaka timezone.
 * Bangla example: "৩১ ডিসেম্বর ২০২৬, দুপুর ২:৪২"
 */
export function formatDhakaDateTime(
  value: string | null | undefined,
  lang: 'bn' | 'en' = 'bn'
): string {
  if (!value) return '';
  const date = parseUtcDate(value);
  if (!date) return '';

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const getPart = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const year = Number(getPart('year'));
  const monthIdx = Number(getPart('month')) - 1;
  const day = Number(getPart('day'));
  let hour24 = Number(getPart('hour'));
  if (hour24 === 24) hour24 = 0;
  const minute = getPart('minute').padStart(2, '0');

  if (lang === 'en') {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  }

  const period = getBnPeriod(hour24);
  const hour12 = hour24 % 12 || 12;
  const monthName = BN_MONTHS[monthIdx] ?? '';
  return `${toBnDigits(day)} ${monthName} ${toBnDigits(year)}, ${period} ${toBnDigits(hour12)}:${toBnDigits(minute)}`;
}
