import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { approveRequest, renameTerritory } from '../../sample-backend';
import { read, resetSampleData, sessionCookie, update } from '../../sample-backend/store';
import { inAnotherTab, signInAs } from '../../sample-backend/testing';
import { ApiError } from '../../shared/api-error';
import { CodeCancelled, SessionContext, type StaffSession } from '../../shared/session';
import AppConfigFeature from './index';

function open(withFreshCode: StaffSession['withFreshCode'] = (action) => action()) {
  const session: StaffSession = { person: { id: 'jon', name: 'Jon', role: 'Operations' }, signOut: () => undefined, withFreshCode };
  render(
    <SessionContext.Provider value={session}>
      <MemoryRouter initialEntries={['/app-config/territories']}>
        <Routes>
          <Route path="/app-config/*" element={<AppConfigFeature />} />
        </Routes>
      </MemoryRouter>
    </SessionContext.Provider>,
  );
}

const showSample = (state: string) => window.history.replaceState(null, '', `/?sample=${state}`);
const search = () => screen.getByRole('searchbox', { name: 'Search for a territory' });
const type = (text: string) => userEvent.type(search(), text);
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const press = async (name: string | RegExp) => userEvent.click(await button(name));
const newName = () => screen.getByLabelText('New name (required)');
const reason = () => screen.getByLabelText('Reason (required)');
/** The text of every cell, row by row, without the row of labels. */
const cells = () => screen.getAllByRole('row').slice(1).map((row) => [...row.children].map((cell) => cell.textContent));

/** Lets a test see and answer the calls that contain `path`. Others go to the sample backend. */
function answerCalls(path: string, reply: (url: string, next: () => Promise<Response>) => Promise<Response>) {
  const answer = window.fetch;
  const server = vi.fn<(url: string) => void>();
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    if (!url.includes(path)) return answer(url, init);
    server(url);
    return reply(url, () => answer(url, init));
  });
  return server;
}
const refuse = (code: string, message: string) => Response.json({ error: { code, message } }, { status: 400 });

async function openForm(withFreshCode?: StaffSession['withFreshCode']) {
  open(withFreshCode);
  await type('old h');
  await press('Old Harbour');
}
async function fill(name = 'New Harbour', why = 'Misspelled') {
  await userEvent.type(newName(), name);
  await userEvent.type(reason(), why);
}

beforeEach(() => {
  resetSampleData();
  signInAs('jon');
});

describe('the search', () => {
  it('is the page of territories, not of a setting with that key', async () => {
    const calls = answerCalls('/app-config/', (_, next) => next());
    open();
    expect(screen.getByRole('heading', { level: 1, name: 'Territory names' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to App config' })).toHaveAttribute('href', '/app-config');
    expect(screen.getByText('Nothing searched yet')).toBeVisible();
    expect(calls).not.toHaveBeenCalled();
  });

  it('waits for 2 characters, and asks once after a few quick ones', async () => {
    const calls = answerCalls('/territories?', (_, next) => next());
    open();
    await type(' o ');
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(calls).not.toHaveBeenCalled();
    expect(screen.getByText('Nothing searched yet')).toBeVisible();
    await userEvent.clear(search());
    await type('old');
    await button('Old Harbour');
    expect(calls.mock.calls).toEqual([['/admin/territories?search=old']]);
  });

  it('shows name, city and district, and marks a name that waits', async () => {
    await renameTerritory('territory-1', { name: 'New Harbour', reason: 'Misspelled' });
    open();
    await type('old');
    await button('Old Harbour');
    expect(cells()).toEqual([
      ['Old HarbourNew name waiting', 'Riverton', 'Docks'],
      ['The Old Mill', 'Eastfield', 'Hillside'],
    ]);
    expect(screen.getByText('2 found.')).toBeVisible();
    await userEvent.clear(search());
    await type('north');
    await button('North Gate');
    expect(cells()).toEqual([['North Gate', 'Riverton', 'No district']]);
  });

  it('never replaces a newer answer with an older one', async () => {
    let answerOld: () => void = () => undefined;
    answerCalls('/territories?', (url, next) =>
      url.endsWith('=old') ? new Promise((resolve) => (answerOld = () => resolve(next()))) : next(),
    );
    open();
    await type('old');
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    await userEvent.clear(search());
    await type('north');
    await button('North Gate');
    await act(async () => {
      answerOld();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(cells()).toEqual([['North Gate', 'Riverton', 'No district']]);
  });

  it('says when nothing is found', async () => {
    open();
    await type('zzz');
    expect(await screen.findByText('Nothing found')).toBeVisible();
    expect(screen.getByText('No territory has “zzz” in its name.')).toBeVisible();
  });

  it('says that there may be more than 50', async () => {
    update((data) => {
      for (let index = 0; index < 51; index += 1) {
        data.territories.push({ id: `f${index}`, name: `Field ${index}`, city: 'Eastfield', district: null, renamedBy: null });
      }
    });
    open();
    await type('field');
    expect(await screen.findByText('Only the first 50 are shown. Type more of the name to find others.')).toBeVisible();
    expect(cells()).toHaveLength(50);
  });

  it('says when it fails, and searches again on Try again', async () => {
    showSample('error');
    open();
    await type('old');
    expect(await screen.findByRole('alert')).toHaveTextContent('The search did not work');
    showSample('');
    await press('Try again');
    expect(await button('Old Harbour')).toBeVisible();
  });
});

describe('the form', () => {
  it('shows the old and new name, and says what will and will not happen', async () => {
    await openForm();
    expect(screen.getByRole('heading', { name: 'Rename Old Harbour' })).toHaveFocus();
    expect(screen.getByText('New: Type a new name')).toBeVisible();
    await fill('  New Harbour ');
    expect(screen.getByText('Now: Old Harbour')).toBeVisible();
    expect(screen.getByText('New: New Harbour')).toBeVisible();
    expect(screen.getByText('Only the name changes')).toBeVisible();
    expect(
      screen.getByText('The owner, borders, contests and old activity entries stay the same. The owner of the territory gets no message.'),
    ).toBeVisible();
    expect(screen.getByText('Nothing changes until another person, an Owner, approves.')).toBeVisible();
  });

  it('sends the request, confirms it, and goes back to the search with fresh results', async () => {
    await openForm();
    await fill('  New Harbour ');
    await press('Send for approval');
    expect(await screen.findByText('You asked to rename Old Harbour to New Harbour')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Sent for approval' })).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Open Approvals' })).toHaveAttribute('href', '/approvals');
    expect(read().otherRequests).toMatchObject([{ newValue: 'New Harbour', reason: 'Misspelled', askedBy: 'Jon', status: 'waiting' }]);
    await press('Back to the search');
    await waitFor(() => expect(search()).toHaveFocus());
    expect(search()).toHaveValue('old h');
    await waitFor(() => expect(cells()).toEqual([['Old HarbourNew name waiting', 'Riverton', 'Docks']]));
  });

  it('is not there for a territory with a waiting name', async () => {
    await renameTerritory('territory-1', { name: 'New Harbour', reason: 'Misspelled' });
    await openForm();
    expect(screen.getByText('A new name is already waiting for approval')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open Approvals' })).toHaveAttribute('href', '/approvals');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Send for approval' })).toBeNull();
  });

  it('goes back to the search on Cancel, and sends nothing', async () => {
    const calls = answerCalls('/rename', (_, next) => next());
    await openForm();
    await fill();
    await press('Cancel');
    await waitFor(() => expect(search()).toHaveFocus());
    expect(calls).not.toHaveBeenCalled();
  });

  it('needs a name and a reason, and goes to the first one that is missing', async () => {
    const calls = answerCalls('/rename', (_, next) => next());
    await openForm();
    await press('Send for approval');
    expect(newName()).toHaveAccessibleDescription(/Enter a new name\./);
    expect(reason()).toHaveAccessibleDescription(/Write a reason\./);
    await waitFor(() => expect(newName()).toHaveFocus());
    await userEvent.type(newName(), 'New Harbour');
    await userEvent.type(reason(), '   ');
    await press('Send for approval');
    await waitFor(() => expect(reason()).toHaveFocus());
    expect(newName()).toHaveAccessibleDescription(expect.not.stringContaining('Enter a new name.'));
    expect(calls).not.toHaveBeenCalled();
  });

  it.each([
    ['a'.repeat(101), 101],
    ['😀'.repeat(51), 102],
  ])('counts characters like the backend: %s is too long', async (name, length) => {
    await openForm();
    await userEvent.click(newName());
    await userEvent.paste(name);
    await userEvent.type(reason(), 'Test');
    await press('Send for approval');
    expect(newName()).toHaveAccessibleDescription(new RegExp(`Use at most 100 characters\\. This is ${length}\\.`));
    expect(read().otherRequests).toEqual([]);
    // The old problem goes away as soon as the name changes.
    await userEvent.type(newName(), '{Backspace}');
    expect(newName()).toHaveAccessibleDescription(expect.not.stringContaining('This is'));
  });

  it('sends 100 characters between spaces', async () => {
    await openForm();
    await userEvent.click(newName());
    await userEvent.paste(`  ${'😀'.repeat(50)}  `);
    await userEvent.type(reason(), 'Test');
    await press('Send for approval');
    await screen.findByText('Nothing changes until another person, an Owner, approves.');
    await waitFor(() => expect(read().otherRequests[0]?.newValue).toBe('😀'.repeat(50)));
  });

  it('refuses a reason that is too long', async () => {
    await openForm();
    await userEvent.type(newName(), 'New Harbour');
    await userEvent.click(reason());
    await userEvent.paste('a'.repeat(2001));
    await press('Send for approval');
    expect(reason()).toHaveAccessibleDescription(/Use at most 2000 characters\. This is 2001\./);
  });

  it('shows why the backend refused, and keeps what was typed', async () => {
    await openForm();
    await fill('Old Harbour');
    await press('Send for approval');
    expect(await screen.findByRole('alert')).toHaveTextContent('Your request was not sent. Choose a different name. Nothing changed.');
    expect(newName()).toHaveValue('Old Harbour');
    expect(reason()).toHaveValue('Misspelled');
    await userEvent.clear(newName());
    await press('Try again');
    expect(newName()).toHaveAccessibleDescription(/Enter a new name\./);
    expect(screen.queryByRole('alert')).toBeNull();
    await userEvent.type(newName(), 'Old Harbour East');
    await press('Send for approval');
    expect(await screen.findByText('You asked to rename Old Harbour to Old Harbour East')).toBeVisible();
  });

  it.each([
    ['not-found', 'This territory does not exist.'],
    ['conflict', 'You already have 20 requests waiting. Withdraw one, or wait until some are decided.'],
    ['paused', 'You can do this 30 times a minute. Wait a moment and try again.'],
  ])('shows the message for %s, and keeps what was typed', async (code, message) => {
    answerCalls('/rename', async () => refuse(code, message));
    await openForm();
    await fill();
    await press('Send for approval');
    expect(await screen.findByRole('alert')).toHaveTextContent(`Your request was not sent. ${message} Nothing changed.`);
    expect(newName()).toHaveValue('New Harbour');
    expect(reason()).toHaveValue('Misspelled');
  });

  it('keeps what was typed when someone else asks first, and points to Approvals', async () => {
    await openForm();
    await fill();
    await act(() => inAnotherTab('mira', (tab) => tab.renameTerritory('territory-1', { name: 'Third name', reason: 'Test' })));
    expect(await screen.findByRole('link', { name: 'Open Approvals' })).toBeVisible();
    await press('Send for approval');
    expect(await screen.findByRole('alert')).toHaveTextContent('A request for this territory is already waiting.');
    expect(newName()).toHaveValue('New Harbour');
  });

  it('confirms the old name that the backend saved, when the name changed meanwhile', async () => {
    await openForm();
    await fill();
    const mine = sessionCookie.get();
    signInAs('mira');
    const { id } = await renameTerritory('territory-1', { name: 'Third name', reason: 'Test' });
    signInAs('tomas');
    await approveRequest(id);
    sessionCookie.set(mine ?? '');
    await press('Send for approval');
    expect(await screen.findByText('You asked to rename Third name to New Harbour')).toBeVisible();
  });

  it('does not say that nothing changed when the answer was lost', async () => {
    answerCalls('/rename', () => Promise.reject(new TypeError('Failed to fetch')));
    await openForm();
    await fill();
    await press('Send for approval');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('this may or may not have been saved. Check before you try again.');
    expect(alert).not.toHaveTextContent('Nothing changed');
  });

  it('sends once, also when pressed twice, and cannot be left while it sends', async () => {
    let finish: () => void = () => undefined;
    const calls = answerCalls('/rename', (_, next) => new Promise((resolve) => (finish = () => resolve(next()))));
    await openForm();
    await fill();
    const send = await button('Send for approval');
    await userEvent.dblClick(send);
    await userEvent.type(newName(), '{Enter}');
    expect(send).toHaveAttribute('aria-disabled', 'true');
    await press('Cancel');
    expect(newName()).toHaveValue('New Harbour');
    await act(async () => finish());
    await screen.findByText('You asked to rename Old Harbour to New Harbour');
    expect(calls).toHaveBeenCalledTimes(1);
    expect(read().otherRequests).toHaveLength(1);
  });

  it('asks for the code through the session, and stays quiet when that is cancelled', async () => {
    const asked = vi.fn();
    await openForm(async (action) => {
      await action().catch((error: unknown) => asked((error as ApiError).code));
      throw new CodeCancelled();
    });
    update((data) => data.sessions.forEach((session) => (session.lastCodeAt = 0)));
    await fill();
    await press('Send for approval');
    await waitFor(() => expect(asked).toHaveBeenCalledWith('code-needed'));
    await waitFor(async () => expect(await button('Send for approval')).toHaveAttribute('aria-disabled', 'false'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(newName()).toHaveValue('New Harbour');
  });
});

it('works with the keyboard alone', async () => {
  open();
  await userEvent.click(search());
  await userEvent.keyboard('old h');
  await button('Old Harbour');
  // Past the table, which can be focused so that it scrolls.
  await userEvent.tab();
  await userEvent.tab();
  await userEvent.keyboard('{Enter}');
  await userEvent.tab();
  await userEvent.keyboard('New Harbour');
  await userEvent.tab();
  await userEvent.keyboard('Misspelled');
  await userEvent.tab();
  await userEvent.keyboard('{Enter}');
  const panel = within(await screen.findByRole('region', { name: 'New name' }));
  expect(await panel.findByRole('heading', { name: 'Sent for approval' })).toHaveFocus();
});
