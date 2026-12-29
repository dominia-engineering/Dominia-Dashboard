import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestTeamChange } from '../../sample-backend';
import { read, resetSampleData } from '../../sample-backend/store';
import { decideInAnotherTab, signInAs, waitingRequest } from '../../sample-backend/testing';
import AuditLogFeature from './index';
import type { AuditEntry } from './types';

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

describe('older entries', () => {
  /** The whole log on the server, oldest first, as the real backend numbers it. */
  let log: AuditEntry[];
  let fails: boolean;
  /** Older entries are answered only after this. */
  let ready: Promise<void>;
  const entry = (id: number, who = id % 2 ? 'Mira' : 'Tomas'): AuditEntry => ({
    id: String(id),
    at: Date.UTC(2026, 0, 1) + id * 60_000,
    who,
    what: `Entry ${id}.`,
    oldValue: '',
    newValue: '',
    reason: '',
  });
  const add = (count: number) => {
    for (let i = 0; i < count; i++) log.push(entry(log.length + 1));
  };
  const shown = () => screen.getAllByRole('row').slice(1).map((row) => row.children[2]?.textContent);
  /** What the page must show: every entry from the newest down to `last`, once each. */
  const downTo = (last: number) => Array.from({ length: log.length - last + 1 }, (_, i) => `Entry ${log.length - i}.`);
  const olderButton = () => screen.queryByRole('button', { name: 'Show older entries' });
  const showOlder = () => userEvent.click(screen.getByRole('button', { name: 'Show older entries' }));
  const comeBack = () => act(async () => void window.dispatchEvent(new Event('focus')));

  beforeEach(() => {
    log = [];
    fails = false;
    ready = Promise.resolve();
    vi.stubGlobal('fetch', async (input: string) => {
      const before = new URL(input, 'http://x').searchParams.get('before');
      if (before && fails) throw new TypeError('no connection');
      if (before) await ready;
      const found = before ? log.filter(({ id }) => Number(id) < Number(before)) : log;
      return Response.json(found.toReversed().slice(0, 500));
    });
  });

  it('open 500 at a time until the first one', async () => {
    add(1200);
    open();
    await screen.findByText('Entry 1200.');
    expect(shown()).toEqual(downTo(701));
    expect(screen.getByRole('status')).toHaveTextContent('This page shows the newest 500.');

    await showOlder();
    await screen.findByText('Entry 201.');
    expect(shown()).toEqual(downTo(201));
    expect(screen.getByRole('status')).toHaveTextContent('This page shows the newest 1000.');

    await showOlder();
    await screen.findByText('Entry 1.');
    expect(shown()).toEqual(downTo(1));
    expect(olderButton()).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('This page shows all 1200 entries.');
    expect(screen.getByRole('status'), 'The button is gone, so keyboard users continue here.').toHaveFocus();
  });

  it('does not offer them when there are none', async () => {
    add(499);
    open();
    await screen.findByText('Entry 499.');
    expect(olderButton()).toBeNull();
    expect(screen.queryByText(/This page shows/)).toBeNull();
  });

  it('says so when exactly 500 turn out to be all', async () => {
    add(500);
    open();
    await screen.findByText('Entry 500.');
    await showOlder();
    expect(await screen.findByText(/This page shows all 500 entries./)).toBeVisible();
    expect(olderButton()).toBeNull();
  });

  it('stay open, without a gap, while new ones arrive', async () => {
    add(1200);
    open();
    await screen.findByText('Entry 1200.');
    await showOlder();
    await screen.findByText('Entry 201.');
    add(30);
    await comeBack();
    await screen.findByText('Entry 1230.');
    expect(shown()).toEqual(downTo(201));
  });

  it('are closed when so many new ones arrive that some would be missing in between', async () => {
    add(1200);
    open();
    await screen.findByText('Entry 1200.');
    await showOlder();
    await screen.findByText('Entry 201.');
    add(1100);
    await comeBack();
    await screen.findByText('Entry 2300.');
    expect(shown()).toEqual(downTo(1801));
    expect(olderButton()).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('This page shows the newest 500.');
  });

  it('the filter keeps the person, covers what is open and says so', async () => {
    add(600);
    log[0] = entry(1, 'Lena');
    open();
    await screen.findByText('Entry 600.');
    const who = screen.getByLabelText('Who');
    expect(within(who).queryByRole('option', { name: 'Lena' })).toBeNull();
    await userEvent.selectOptions(who, 'Tomas');
    expect(shown()).toHaveLength(250);
    expect(screen.getByRole('status')).toHaveTextContent('The filter covers only these.');

    await showOlder();
    await waitFor(() => expect(shown()).toHaveLength(300));
    expect(who).toHaveValue('Tomas');
    expect(screen.getByRole('status')).not.toHaveTextContent('The filter covers only these.');
    await userEvent.selectOptions(who, 'Lena');
    expect(shown()).toEqual(['Entry 1.']);
  });

  it('that do not load change nothing, and can be asked for again', async () => {
    add(600);
    open();
    await screen.findByText('Entry 600.');
    fails = true;
    await showOlder();
    expect(await screen.findByRole('alert')).toHaveTextContent('The older entries did not load');
    expect(shown()).toEqual(downTo(101));
    fails = false;
    await showOlder();
    await screen.findByText('Entry 1.');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(shown()).toEqual(downTo(1));
  });

  it('are asked for once when the button is pressed twice', async () => {
    add(1600);
    open();
    await screen.findByText('Entry 1600.');
    let answer = () => {};
    ready = new Promise((resolve) => (answer = resolve));
    await showOlder();
    await userEvent.click(screen.getByRole('button', { name: 'Loading' }));
    await act(async () => answer());
    await screen.findByText('Entry 601.');
    expect(shown()).toEqual(downTo(601));
  });
});

it('says why it is empty', async () => {
  showSample('empty');
  open();
  expect(await screen.findByText('No entries yet')).toBeVisible();
});
