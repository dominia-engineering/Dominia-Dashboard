import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** What a live build must never hold. Runs at the end of `npm run build`. */
const FORBIDDEN = [
  ['a sample email', /@example\.com/i],
  ['a sample login', /field-desk-2026|local-only-|417205/i],
  ['a sample password hash', /b7283bf54f57ed2b/i],
  ['a sample recovery code', /\b(MIRA|TOMA|JONO)-\d{4}/],
  ['a sample setup key', /SAMP LEKE|SAMPLEKEY/],
  ['a sample tool or address', /dominiaSample|sample-(backend|data|session|invite|expired)|[?&]sample=|dominia-sample/i],
  ['the word sample', /\bsamples?\b/i],
  ['a mention of Supabase', /supabase/i],
  ['a Supabase key', /\bsb_(secret|publishable)_|service_role/i],
  ['a token', /\beyJ[\w-]{10,}\.[\w-]{10,}/],
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ['a source map', /sourceMappingURL=/],
];

/** Says what is wrong with one file, without repeating what was found. */
export function problemsIn(name, text) {
  const found = FORBIDDEN.filter(([, pattern]) => pattern.test(text)).map(([what]) => `${name} holds ${what}`);
  if (/\.map$|\.env/.test(name)) found.push(`${name} must not be published`);
  return found;
}

export function checkFolder(folder) {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  const names = files.map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)));
  const problems = names.flatMap((name) => problemsIn(name, readFileSync(path.join(folder, name), 'latin1')));
  // A check that looked at nothing proves nothing.
  if (!names.includes('index.html') || !names.some((name) => name.endsWith('.js'))) problems.push('There is no complete build here');
  return { count: names.length, problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { count, problems } = checkFolder(path.resolve(process.argv[2] ?? 'dist'));
  if (problems.length > 0) {
    console.error(`The build must not be published:\n${problems.map((problem) => `- ${problem}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`Checked ${count} built files: no sample data, sample logins or keys.`);
}
