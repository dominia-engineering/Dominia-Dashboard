import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { SAMPLE_CODE, seed } from '../src/sample-backend/seed';
import { SAMPLE_INVITE } from '../src/sample-backend/sample-invites';
import { checkFolder, problemsIn } from './check-build.js';

let folder;
beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'dominia-build-'));
});
afterEach(() => rmSync(folder, { recursive: true }));
const put = (name, text) => writeFileSync(path.join(folder, name), text);

it('finds every sample login that exists', () => {
  const people = seed(Date.now()).people;
  const secrets = people.flatMap((person) => [person.email, person.passwordHash, ...person.recoveryCodes]).filter(Boolean);
  expect(secrets.length).toBeGreaterThan(10);
  for (const text of [...secrets, SAMPLE_CODE, SAMPLE_INVITE]) expect(problemsIn('a.js', `x="${text}"`), text).not.toEqual([]);
});

it.each([
  'window.dominiaSample={}',
  '"/team?sample=error"',
  '"All names and numbers are samples."',
  'createClient("https://abc.supabase.co")',
  '"sb_publishable_abc"',
  '"sb_secret_abc"',
  '"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.x"',
  '//# sourceMappingURL=a.js.map',
])('refuses %s', (text) => {
  expect(problemsIn('a.js', text)).not.toEqual([]);
});

it('names the file and not the value', () => {
  expect(problemsIn('assets/a.js', '"sb_secret_abc"')).toEqual(['assets/a.js holds a Supabase key']);
});

it('accepts a clean build, and refuses an empty or incomplete one', () => {
  expect(checkFolder(folder).problems).toEqual(['There is no complete build here']);
  put('index.html', '<div id="root">');
  put('a.js', 'fetch("/admin/team")');
  expect(checkFolder(folder)).toEqual({ count: 2, problems: [] });
  put('a.js.map', '{}');
  expect(checkFolder(folder).problems).toEqual(['a.js.map must not be published']);
});
