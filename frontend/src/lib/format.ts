import type { Lang } from '../i18n/translations';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBnDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatDigits(input: string | number, lang: Lang): string {
  const s = String(input);
  return lang === 'bn' ? toBnDigits(s) : s;
}

export function formatNumber(
  value: number | string | null | undefined,
  lang: Lang
): string {
  if (value === null || value === undefined || value === '') return '';
  const num = Number(value);
  if (Number.isNaN(num)) return formatDigits(String(value), lang);
  const formatted = num.toLocaleString('en-US');
  return lang === 'bn' ? toBnDigits(formatted) : formatted;
}

export function formatCurrency(
  value: number | string | null | undefined,
  lang: Lang
): string {
  const formatted = formatNumber(value, lang);
  if (!formatted) return '';
  return `৳${formatted}`;
}

export function formatPercent(
  value: number | string | null | undefined,
  lang: Lang
): string {
  const formatted = formatNumber(value, lang);
  if (!formatted) return '';
  return `${formatted}%`;
}
