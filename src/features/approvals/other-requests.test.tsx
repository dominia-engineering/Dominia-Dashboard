import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { approveRequest, declineRequest, requestOtherChange, requestTeamChange, requestUndo } from '../../sample-backend';
import { read, resetSampleData, update } from '../../sample-backend/store';
import { signInAs } from '../../sample-backend/testing';
import type { Role } from '../../shared/roles';
import { SessionContext, type StaffSession } from '../../shared/session';
import ApprovalsFeature from './index';
import WaitingCount from './WaitingCount';

/** Requests about settings and territory names. Those about the team are in approvals.test.tsx. */

function open(id: string, role: Role = 'Owner') {
  signInAs(id);
  const session: StaffSession = { person: { id, name: id, role }, signOut: () => undefined, withFreshCode: (action) => action() };
  render(
    <SessionContext.Provider value={session}>
      <MemoryRouter>
        <ApprovalsFeature />
        <div data-testid="count">
          <WaitingCount />
        </div>
      </MemoryRouter>
    </SessionContext.Provider>,
  );
}

async function askChat(who: string, value = 'Off') {
  signInAs(who);
  return requestOtherChange({ area: 'App config', key: 'features.chat', value, reason: 'Too much spam' });
}
async function askRename(who: string) {
  signInAs(who);
  return requestOtherChange({ area: 'Territory names', key: 'territory-1', value: 'New Harbour', reason: 'Misspelled' });
}
async function approvedChat() {
  const { id } = await askChat('jon');
  signInAs('tomas');
  await approveRequest(id);
  return id;
}

const button = (name: string | RegExp) => screen.findByRole('button', { name });
const details = async () => within(await screen.findByRole('region', { name: 'Request' }));
const status = (text: string) =>
  waitFor(() => expect(screen.getByRole('heading', { level: 2 })).toHaveAccessibleDescription(text));
const rows = () => screen.getAllByRole('listitem').map((item) => item.textContent);
/** The names of the buttons beside the open request. */
const offered = async () => (await details()).queryAllByRole('button').map((item) => item.textContent);

beforeEach(resetSampleData);

describe('an Owner', () => {
  it('sees all three kinds of request together, and a count of all', async () => {
    await askChat('jon');
    await askRename('jon');
    signInAs('tomas');
    await requestTeamChange({ action: 'remove-access', personId: 'nia', reason: 'Left' });
    open('mira');
    expect(await screen.findByText('4 for you to decide')).toBeVisible();
    expect(screen.getByTestId('count')).toHaveTextContent('4 for you to decide');
    const list = rows();
    expect(list[0]).toMatch(/^Remove access for Nia.*Team, asked by Tomas$/);
    expect(list).toContainEqual(expect.stringMatching(/^Change Chat to Off.*App config, asked by Jon$/));
    expect(list).toContainEqual(expect.stringMatching(/^Rename Old Harbour to New Harbour.*Territory names, asked by Jon$/));
    // The open one is a removal. The requests without a person must not be shown as about the same person.
    expect(screen.queryByText(/This is also waiting/)).toBeNull();
  });

  it('approves a new value, and sees that players notice nothing', async () => {
    await askChat('jon');
    open('mira');
    await userEvent.click(await button(/^Change Chat/));
    const panel = await details();
    for (const text of ['Now: On', 'New: Off', 'The new value is saved in App config', 'Asked by Jon, Operations', 'Too much spam']) {
      expect(panel.getByText(text)).toBeVisible();
    }
    expect(panel.getByText('The game does not use saved values yet, so nothing changes for players.')).toBeVisible();
    expect(await offered()).toEqual(['Approve the new value', 'Decline']);
    await userEvent.click(await button('Approve the new value'));
    await status('Approved');
    expect(panel.getByText('Saved now: Off')).toBeVisible();
    expect(panel.getByText('Was: On')).toBeVisible();
    expect(read().settingVersions).toMatchObject([{ key: 'features.chat', version: 1, newValue: 'Off', changedBy: 'Jon' }]);
  });

  it('declines a new value', async () => {
    await askChat('jon');
    open('mira');
    await userEvent.click(await button(/^Change Chat/));
    await userEvent.click(await button('Decline'));
    await status('Declined');
    expect((await details()).getByText('Asked for: Off')).toBeVisible();
    expect(read().settingVersions).toEqual([]);
  });

  it('reads why, when the setting changed while the request waited', async () => {
    await askChat('jon');
    update((data) => data.settingVersions.push({
      key: 'features.chat', version: 1, oldValue: 'On', newValue: 'Off', reason: 'x', changedBy: 'Mira', changedAt: 0, undoesVersion: null, requestId: 'x',
    }));
    open('mira');
    await userEvent.click(await button(/^Change Chat/));
    await userEvent.click(await button('Approve the new value'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not approved. This setting changed after the request was made.');
  });

  it('can only decline a territory name, and reads why', async () => {
    await askRename('jon');
    open('mira');
    await userEvent.click(await button(/^Rename Old Harbour/));
    const panel = await details();
    expect(panel.getByText('Now: Old Harbour')).toBeVisible();
    expect(panel.getByText('New: New Harbour')).toBeVisible();
    expect(panel.getByText('Names of territories cannot be changed yet')).toBeVisible();
    expect(await offered()).toEqual(['Decline']);
    await userEvent.click(await button('Decline'));
    await status('Declined');
  });

  it('withdraws their own, and cannot decide it', async () => {
    await askChat('mira');
    open('mira');
    await userEvent.click(await button(/^Change Chat/));
    expect((await details()).getByText('Someone else must approve this')).toBeVisible();
    expect(await offered()).toEqual(['Withdraw']);
    expect(screen.getByTestId('count')).toHaveTextContent('1 for you to decide');
    await userEvent.click(await button('Withdraw'));
    await status('Withdrawn');
  });

  it('asks to undo a new value, then sees that a second undo has to wait', async () => {
    await approvedChat();
    open('mira');
    await userEvent.click(await button('Decided'));
    await userEvent.click(await button('Undo this change'));
    expect(screen.getByText('New: On')).toBeVisible();
    await userEvent.type(screen.getByLabelText('Reason (required)'), 'Players miss it');
    await userEvent.click(await button('Send for approval'));
    expect(await screen.findByText('Undo has to wait: another request about Chat is waiting for approval.')).toBeVisible();
    expect(read().otherRequests.at(-1)).toMatchObject({ title: 'Change Chat back to On', status: 'waiting', askedBy: 'Mira' });
  });

  it('approves an undo, and sees that the first change does not count any more', async () => {
    const id = await approvedChat();
    signInAs('mira');
    await requestUndo(id, 'Players miss it');
    open('tomas');
    await userEvent.click(await button(/^Change Chat back to On/));
    await userEvent.click(await button('Approve the undo'));
    await status('Approved');
    expect(read().settingVersions.at(-1)).toMatchObject({ version: 2, newValue: 'On', undoesVersion: 1 });
    await userEvent.click(await button('Decided'));
    await userEvent.click(await button(/^Change Chat to Off/));
    expect(await screen.findByText('This took effect, but Chat changed later.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Undo this change' })).toBeNull();
  });
});

describe('Operations', () => {
  it('sees settings and territory names, never the team, and has nothing to decide', async () => {
    await askChat('mira');
    await askRename('jon');
    open('jon', 'Operations');
    expect(await screen.findByText('Nothing for you to decide')).toBeVisible();
    expect(rows()).toHaveLength(2);
    expect(document.body.textContent).not.toMatch(/Lena|two-step/);
    expect(screen.getByTestId('count')).toBeEmptyDOMElement();
  });

  it.each([askChat, askRename])('is told that an Owner must approve, and gets no buttons', async (ask) => {
    await ask('mira');
    open('jon', 'Operations');
    expect((await details()).getByText('An Owner must approve this')).toBeVisible();
    expect(await offered()).toEqual([]);
  });

  it.each([askChat, askRename])('withdraws their own', async (ask) => {
    await ask('jon');
    open('jon', 'Operations');
    expect((await details()).getByText('An Owner must approve this')).toBeVisible();
    expect(await offered()).toEqual(['Withdraw']);
    await userEvent.click(await button('Withdraw'));
    await status('Withdrawn');
    expect(read().otherRequests[0]).toMatchObject({ status: 'withdrawn', decidedBy: 'Jon' });
  });

  it('sees what was decided, without an undo', async () => {
    await approvedChat();
    open('jon', 'Operations');
    await userEvent.click(await button('Decided'));
    expect(rows()).toEqual([expect.stringMatching(/^Change Chat to Off.*Approved by Tomas, asked by Jon$/)]);
    expect((await details()).getByText('Saved now: Off')).toBeVisible();
    expect(await offered()).toEqual([]);
  });

  it('reads why a request of someone who left was cancelled, without a mention of the audit log', async () => {
    await askChat('jon');
    signInAs('mira');
    const removal = await requestTeamChange({ action: 'remove-access', personId: 'jon', reason: 'Left' });
    signInAs('tomas');
    await approveRequest(removal.id);
    update((data) => data.people.forEach((person) => person.id === 'asha' && (person.role = 'Operations')));
    open('asha', 'Operations');
    await userEvent.click(await button('Decided'));
    await status('Cancelled');
    expect(screen.getByText('Cancelled, because Jon may no longer ask for this.')).toBeVisible();
    expect(screen.queryByText(/audit log/)).toBeNull();
  });

  it('reads where decided requests go when there are none', async () => {
    const { id } = await askChat('jon');
    open('jon', 'Operations');
    await userEvent.click(await button('Decided'));
    expect(await screen.findByText(/Requests about settings and territory names move here once they are decided/)).toBeVisible();
    signInAs('mira');
    await declineRequest(id);
  });
});
