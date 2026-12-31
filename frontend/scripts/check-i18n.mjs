import fs from 'node:fs';
import path from 'node:path';

const translationsPath = path.resolve('src/i18n/translations.ts');
const content = fs.readFileSync(translationsPath, 'utf-8');

function extractKeys(sectionName) {
  const re = new RegExp(`${sectionName}:\\s*\\{([\\s\\S]*?)\\n  \\},`);
  const match = content.match(re);
  if (!match) {
    throw new Error(`Could not find section "${sectionName}" in translations.ts`);
  }
  const body = match[1];
  const keys = [];
  for (const line of body.split('\n')) {
    const keyMatch = line.match(/^\s{4}([a-zA-Z0-9_]+)\s*:/);
    if (keyMatch) keys.push(keyMatch[1]);
  }
  return keys;
}

const bnKeys = extractKeys('bn');
const enKeys = extractKeys('en');
const bnSet = new Set(bnKeys);
const enSet = new Set(enKeys);

const missingInEn = bnKeys.filter((k) => !enSet.has(k));
const missingInBn = enKeys.filter((k) => !bnSet.has(k));

// Verify English section has zero Bangla characters
const enMatch = content.match(/en:\s*\{([\s\S]*?)\n  \},/);
const enBody = enMatch ? enMatch[1] : '';
const bnCharInEn = /[\u0980-\u09FF]/.test(enBody);

console.log(`i18n key check: bn=${bnKeys.length}, en=${enKeys.length}`);
if (missingInEn.length) {
  console.error('Keys missing in en:', missingInEn);
}
if (missingInBn.length) {
  console.error('Keys missing in bn:', missingInBn);
}
if (bnCharInEn) {
  console.error('Found Bangla characters inside the English (en) dictionary!');
}

// List remaining files with hardcoded Bangla strings outside src/i18n and src/lib
function walk(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(full));
    } else if (full.endsWith('.tsx') || full.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
}

const bnRe = /[\u0980-\u09FF]/;
const remaining = [];
for (const file of walk(path.resolve('src'))) {
  const rel = path.relative(process.cwd(), file);
  if (rel.startsWith('src/i18n/') || rel.startsWith('src/lib/')) continue;
  const lines = fs.readFileSync(file, 'utf-8').split('\n');
  const count = lines.filter((l) => bnRe.test(l)).length;
  if (count > 0) remaining.push({ rel, count });
}

if (remaining.length) {
  console.log('\nRemaining files with inline Bangla strings (to migrate incrementally):');
  for (const r of remaining) {
    console.log(`  - ${r.rel}: ${r.count} lines`);
  }
}

if (missingInEn.length || missingInBn.length || bnCharInEn) {
  process.exit(1);
}
console.log('\nPASS: bn and en dictionaries have identical keys and en contains no Bangla text.');
