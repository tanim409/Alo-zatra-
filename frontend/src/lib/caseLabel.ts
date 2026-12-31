import type { CaseItem, UserRole } from '../types';

export function getCaseDisplayLabel(
  item: Pick<
    CaseItem,
    'case_code' | 'child_name' | 'address' | 'age' | 'gender' | 'target_class' | 'district' | 'upazila'
  >,
  role: UserRole | undefined,
  lang: 'bn' | 'en',
  districtLabel: (code: string) => string
): string {
  const area = item.address || item.upazila || districtLabel(item.district);

  if (item.child_name) {
    if (role === 'family') {
      return lang === 'bn'
        ? `${item.child_name}-এর আবেদন • ${area}`
        : `${item.child_name}'s Application • ${area}`;
    }
    return `${item.child_name} • ${area}`;
  }

  const genderText =
    item.gender === 'girl'
      ? lang === 'bn'
        ? 'মেয়ে'
        : 'girl'
      : lang === 'bn'
      ? 'ছেলে'
      : 'boy';

  return lang === 'bn'
    ? `${item.age} বছরের ${genderText}, ${item.target_class}, ${area}`
    : `${item.age} yrs ${genderText}, ${item.target_class}, ${area}`;
}

export function formatRefCode(caseCode: string, lang: 'bn' | 'en'): string {
  return lang === 'bn' ? `রেফারেন্স নং: ${caseCode}` : `Ref: ${caseCode}`;
}
