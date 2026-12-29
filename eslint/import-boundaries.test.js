import path from 'node:path';
import { Linter } from 'eslint';
import { expect, it } from 'vitest';
import rule from './import-boundaries.js';

const cwd = path.resolve('.');

function problems(file, code) {
  const linter = new Linter({ cwd });
  const found = linter.verify(
    code,
    [{ files: ['**/*.ts', '**/*.tsx'], plugins: { dominia: { rules: { boundaries: rule } } }, rules: { 'dominia/boundaries': 'error' } }],
    { filename: path.join(cwd, 'src', file) },
  );
  return found.map((item) => item.message);
}

it.each([
  ['features/team/TeamPage.tsx', "import '../auth';", 'must not import the "auth" feature'],
  ['features/team/TeamPage.tsx', "export * from '../auth/index';", 'must not import the "auth" feature'],
  ['features/team/TeamPage.tsx', "import('../auth');", 'must not import the "auth" feature'],
  ['features/team/team.test.tsx', "import '../auth';", 'must not import the "auth" feature'],
  ['features/team/TeamPage.tsx', "import '../../sample-backend';", 'Only tests may import the sample backend'],
  ['features/team/pages/api.ts', "import '../../../sample-backend';", 'Only tests may import the sample backend'],
  ['features/team/api.ts', "import '../../sample-backend';", 'Only tests may import the sample backend'],
  ['app/App.tsx', "import '../sample-backend';", 'Only tests may import the sample backend'],
  ['shared/session.ts', "import '../sample-backend';", 'Only tests may import the sample backend'],
  ['shared/session.ts', "import '../features/auth';", 'Shared code must not import a feature'],
  ['shared/session.ts', "import '/src/features/auth';", 'Shared code must not import a feature'],
  ['features/team/TeamPage.tsx', "import '../../app/features';", 'must not import from app'],
  ['sample-backend/team.ts', "import '../features/team';", 'must not import a feature'],
])('refuses %s with %s', (file, code, text) => {
  expect(problems(file, code)).toEqual([expect.stringContaining(text)]);
});

it.each([
  ['test-setup.ts', "import './sample-backend/http';"],
  ['features/team/team.test.tsx', "import '../../sample-backend/testing';"],
  ['features/team/TeamPage.tsx', "import './api'; import '../../shared/session'; import 'react';"],
  ['app/App.tsx', "import '../features/auth';"],
  ['sample-backend/team.ts', "import '../shared/roles';"],
])('allows %s with %s', (file, code) => {
  expect(problems(file, code)).toEqual([]);
});
