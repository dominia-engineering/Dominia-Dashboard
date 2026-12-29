import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { requestTeamChange } from '../../sample-backend';
import { read, resetSampleData } from '../../sample-backend/store';
import { decideInAnotherTab, signInAs, waitingRequest } from '../../sample-backend/testing';
import AuditLogFeature from './index';

function open() {
  render(
    <MemoryRouter>
      <AuditLogFeature />
    </MemoryRouter>,
  );
}

const showSample = (state: string) => window.history.replaceState(null, '', `/?sample=${state}`);
const cells = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.children].slice(1).map((cell) => cell.textContent));

beforeEach(() => {
  resetSampleData();
  signInAs('mira');
});

it('shows who, what, old value, new value and reason, newest first, and adds new entries by itself', async () => {
  await requestTeamChange({ action: 'change-role', personId: 'jon', role: 'Support', reason: 'Moving' });
  open();
  expect(await screen.findByText('Yesterday, 16:20')).toBeVisible();
  const asked = ['Mira', 'Asked: Change Jon from Operations to Support', 'Operations', 'Support', 'Moving'];
  const reset = [
    'Tomas',
    'Asked: Reset two-step sign-in for Lena',
    'Password set and authenticator app linked',
    'Must set a new password and link an authenticator app again',
    'Lena has a new phone',
  ];
  expect(cells()).toEqual([asked, reset]);

  await act(() => decideInAnotherTab('tomas', waitingRequest('Jon').id, 'approve'));
  expect(await screen.findByText('Approved: Change Jon from Operations to Support')).toBeVisible();
  expect(cells()[0]).toEqual(['Tomas', 'Approved: Change Jon from Operations to Support', 'Operations', 'Support', 'Moving']);
});

it('filters by person', async () => {
  await requestTeamChange({ action: 'remove-access', personId: 'nia', reason: 'Left' });
  open();
  await screen.findByText('Asked: Remove access for Nia');
  const who = screen.getByLabelText('Who');
  expect(within(who).getAllByRole('option').map((option) => option.textContent)).toEqual(['Everyone', 'Mira', 'Tomas']);
  await userEvent.selectOptions(who, 'Tomas');
  expect(cells().map(([name]) => name)).toEqual(['Tomas']);
  await userEvent.selectOptions(who, 'Everyone');
  expect(cells()).toHaveLength(2);
});

it('offers nothing to change an entry with', async () => {
  open();
  await screen.findByText('Yesterday, 16:20');
  expect(screen.queryAllByRole('button')).toHaveLength(0);
  expect(screen.queryAllByRole('textbox')).toHaveLength(0);
});

it.each([
  ['loading', 'status', 'Loading'],
  ['error', 'alert', 'The audit log did not load'],
])('keeps its layout in the %s state', async (state, role, text) => {
  showSample(state);
  open();
  expect(await screen.findByRole(role)).toHaveTextContent(text);
  expect(screen.getByRole('columnheader', { name: 'New value' })).toBeVisible();
});

it('says when older entries are not shown', async () => {
  const [entry] = read().audit;
  const many = Array.from({ length: 500 }, (_, index) => ({ ...entry, id: String(index) }));
  vi.stubGlobal('fetch', async () => Response.json(many));
  open();
  expect(await screen.findByText(/This page shows the newest 500./)).toBeVisible();
});

it('says why it is empty', async () => {
  showSample('empty');
  open();
  expect(await screen.findByText('No entries yet')).toBeVisible();
});
