import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetSampleData, update } from '../../sample-backend/store';
import { saveSetting, signInAs } from '../../sample-backend/testing';
import AppConfigFeature from './index';

const CHAT = 'features.chat';
const CLAIM = 'economy.claim_gold_cost';

function open(path = '') {
  render(
    <MemoryRouter initialEntries={[`/app-config${path}`]}>
      <Routes>
        <Route path="/app-config/*" element={<AppConfigFeature />} />
      </Routes>
    </MemoryRouter>,
  );
}

const showSample = (state: string) => window.history.replaceState(null, '', `/?sample=${state}`);
const setOverrides = (values: Record<string, string>) => update((data) => void (data.overrides = values));
const comeBack = () => act(async () => void window.dispatchEvent(new Event('focus')));
/** The text of every cell, row by row, without the row of labels. */
const cells = (table: string) =>
  within(screen.getByRole('region', { name: table }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.children].map((cell) => cell.textContent));
/** Every request that the pages sent. */
function watchCalls() {
  const answer = window.fetch;
  const server = vi.fn<typeof fetch>((input, init) => answer(input, init));
  vi.stubGlobal('fetch', server);
  return () => server.mock.calls.map(([input, init]) => `${init?.method} ${String(input)}`);
}

beforeEach(() => {
  resetSampleData();
  signInAs('mira');
});

describe('the list of settings', () => {
  it('shows each group with names, values, where they come from and the last change', async () => {
    await saveSetting(CHAT, 'Off', 'Spam');
    setOverrides({ 'flags.streaks': 'On' });
    open();
    expect(await screen.findByRole('heading', { name: 'Features' })).toBeVisible();
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Features',
      'Screens and rules',
      'Prices and rewards',
    ]);
    expect(cells('Features')).toEqual([
      ['ContestsPlayers can contest a territory of someone else.', 'On', 'Firebase or code', 'Never changed here'],
      ['ChatPlayers can send chat messages.', 'Off', 'Saved', expect.stringMatching(/^Today, \d\d:\d\d, asked by Jon$/)],
    ]);
    expect(cells('Screens and rules')).toEqual([
      ['StreaksCounts and shows daily streaks.', 'On', 'FLAG_OVERRIDES', 'Never changed here'],
    ]);
    expect(cells('Prices and rewards')[0]?.[1]).toBe('Small 10, medium 25, large 60, epic 120');
  });

  it('says that these are the values today, that the game ignores saved ones, and that no setting can be changed here', async () => {
    open();
    expect(
      await screen.findByText(
        'These are the values today, except those marked Saved: the game does not use saved values yet. No setting can be changed here yet. To ask for a new name of a territory, open Territory names.',
      ),
    ).toBeVisible();
    expect(screen.getByText(/A build of the app can have its own values built in. This page cannot see those./)).toBeVisible();
  });

  it('has a link to the territory names', async () => {
    open();
    await userEvent.click(screen.getByRole('link', { name: 'Territory names' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Territory names' })).toHaveFocus();
    await userEvent.click(screen.getByRole('link', { name: 'Back to App config' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'App config' })).toHaveFocus();
  });

  it('opens a setting', async () => {
    open();
    await userEvent.click(await screen.findByRole('link', { name: 'Chat' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Chat' })).toHaveFocus();
    expect(screen.getByText('Players can send chat messages.')).toBeVisible();
  });

  it('shows a new value by itself', async () => {
    open();
    await screen.findByRole('link', { name: 'Chat' });
    await act(() => saveSetting(CHAT, 'Off', 'Spam'));
    await comeBack();
    await waitFor(() => expect(cells('Features')[1]?.[1]).toBe('Off'));
  });

  it.each([
    ['loading', 'status', 'Loading'],
    ['error', 'alert', 'The settings did not load'],
  ])('keeps its layout in the %s state', async (state, role, text) => {
    showSample(state);
    open();
    expect(await screen.findByRole(role)).toHaveTextContent(text);
    expect(screen.getByRole('columnheader', { name: 'Comes from' })).toBeVisible();
  });

  it('loads on Try again', async () => {
    showSample('error');
    open();
    const again = await screen.findByRole('button', { name: 'Try again' });
    showSample('');
    await userEvent.click(again);
    expect(await screen.findByRole('link', { name: 'Chat' })).toBeVisible();
  });
});

describe('the FLAG_OVERRIDES warning', () => {
  const warning = () => screen.queryByText('Warning: FLAG_OVERRIDES is set on the server');

  it('is not there when it is not set', async () => {
    open();
    await screen.findByRole('link', { name: 'Chat' });
    expect(warning()).toBeNull();
    expect(screen.queryByText(/FLAG_OVERRIDES/)).toBeNull();
  });

  it.each([
    ['decides a setting', { [CHAT]: 'Off' }],
    ['decides nothing, for example because it cannot be read', {}],
  ])('is there when it is set and %s', async (_, values) => {
    setOverrides(values);
    open();
    await screen.findByRole('link', { name: 'Chat' });
    expect(warning()).toBeVisible();
    expect(screen.getByText(/Values in this server setting win over saved ones/)).toBeVisible();
  });

  it('is on the page of a setting that it decides, and not on another one', async () => {
    await saveSetting(CHAT, 'Off', 'Spam');
    setOverrides({ [CHAT]: 'On' });
    open(`/${CHAT}`);
    expect(await screen.findByText('Warning: FLAG_OVERRIDES decides this value')).toBeVisible();
    await userEvent.click(screen.getByRole('link', { name: 'Back to App config' }));
    await userEvent.click(await screen.findByRole('link', { name: 'Contests' }));
    await screen.findByText('No changes yet');
    expect(screen.queryByText(/FLAG_OVERRIDES/)).toBeNull();
  });
});

describe('the history of a setting', () => {
  it('shows every change, newest first, with an undo', async () => {
    await saveSetting(CLAIM, 'Small 12, medium 30, large 70, epic 150', 'Too cheap');
    await saveSetting(CLAIM, 'Small 10, medium 25, large 60, epic 120', 'Players left', { isUndo: true });
    open(`/${CLAIM}`);
    const [low, high] = ['Small 10, medium 25, large 60, epic 120', 'Small 12, medium 30, large 70, epic 150'];
    await screen.findByText('Undoes version 1');
    const today = expect.stringMatching(/^Today, \d\d:\d\d$/);
    expect(cells('History')).toEqual([
      ['2', today, 'Mira', high, `${low}Undoes version 1`, 'Players left'],
      ['1', today, 'Jon', low, high, 'Too cheap'],
    ]);
    expect(screen.getByText('The game does not use saved values yet.')).toBeVisible();
  });

  it('says when nothing was saved', async () => {
    open(`/${CHAT}`);
    expect(await screen.findByText('No changes yet')).toBeVisible();
    expect(screen.getByText('Never changed here')).toBeVisible();
  });

  it('shows Loading', async () => {
    showSample('loading');
    open(`/${CHAT}`);
    expect(await screen.findByRole('status')).toHaveTextContent('Loading');
    expect(screen.getByRole('columnheader', { name: 'Reason' })).toBeVisible();
  });

  it('says when it did not load, beside the value, and loads on Try again', async () => {
    const answer = window.fetch;
    vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
      url.endsWith('/history') ? Promise.reject(new TypeError('Failed to fetch')) : answer(url, init),
    );
    open(`/${CHAT}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('The history did not load');
    expect(await screen.findByRole('heading', { name: 'Current setting' })).toBeVisible();
    vi.stubGlobal('fetch', answer);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No changes yet')).toBeVisible();
  });

  it('says when there is no such setting', async () => {
    open('/features.nothing');
    expect(await screen.findByText('No such setting')).toBeVisible();
    expect(screen.queryByRole('region', { name: 'History' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to App config' })).toBeVisible();
  });

  it('says when there may be older changes', async () => {
    const answer = window.fetch;
    const many = Array.from({ length: 500 }, (_, index) => ({
      version: 600 - index, oldValue: 'On', newValue: 'Off', reason: 'Test', changedBy: 'Jon', changedAt: 0, undoesVersion: null,
    }));
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => (url.endsWith('/history') ? Response.json(many) : answer(url, init)));
    open(`/${CHAT}`);
    expect(await screen.findByText('This page shows the newest 500 changes.')).toBeVisible();
  });
});

it.each([
  ['the list', ''],
  ['a setting', `/${CHAT}`],
])('offers nothing to change on %s, and only reads', async (_, path) => {
  await saveSetting(CHAT, 'Off', 'Spam');
  setOverrides({ 'flags.streaks': 'On' });
  const calls = watchCalls();
  open(path);
  await screen.findByText('Saved');
  await waitFor(() => expect(screen.queryByText('Loading')).toBeNull());
  for (const role of ['button', 'textbox', 'checkbox', 'switch', 'radio', 'combobox', 'spinbutton']) {
    expect(screen.queryAllByRole(role), role).toEqual([]);
  }
  expect(calls().length).toBeGreaterThan(0);
  for (const call of calls()) expect(call).toMatch(/^GET \/admin\/app-config/);
});
