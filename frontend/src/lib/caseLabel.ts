import type { CaseItem, UserRole } from '../types';

export function getCaseDisplayLabel(
  item: Pick<
    CaseItem,
    | 'case_code'
    | 'child_name'
    | 'nickname'
    | 'address'
    | 'age'
    | 'gender'
    | 'target_class'
    | 'district'
    | 'upazila'
    | 'visibility_level'
  >,
  role: UserRole | undefined,
  lang: 'bn' | 'en',
  districtLabel: (code: string) => string
): string {
  const area = item.upazila || districtLabel(item.district);

  // Approved supporter, admin, or owning family: full name + full address
  if (item.child_name) {
    const fullPlace = item.address || area;
    if (role === 'family') {
      return lang === 'bn'
        ? `${item.child_name}-এর আবেদন • ${fullPlace}`
        : `${item.child_name}'s Application • ${fullPlace}`;
    }
    return `${item.child_name} • ${fullPlace}`;
  }

  // Verified supporter before approval: "<nickname>, <area>" when nickname exists
  if (item.visibility_level === 'verified_supporter' && item.nickname) {
    return `${item.nickname}, ${area}`;
  }

  // Everyone else / fallback: "<area>-এর <age> বছরের <ছেলে/মেয়ে>, ক্লাস <n>"
  const genderText =
    item.gender === 'girl'
      ? lang === 'bn'
        ? 'মেয়ে'
        : 'girl'
      : lang === 'bn'
      ? 'ছেলে'
      : 'boy';

  return lang === 'bn'
    ? `${area}-এর ${item.age} বছরের ${genderText}, ${item.target_class}`
    : `${item.age} yrs ${genderText} from ${area}, ${item.target_class}`;
}

export function formatRefCode(caseCode: string, lang: 'bn' | 'en'): string {
  return lang === 'bn' ? `রেফারেন্স নং: ${caseCode}` : `Ref: ${caseCode}`;
}
