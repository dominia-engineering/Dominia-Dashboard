import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { approveRequest, requestTeamChange, type NewTeamRequest } from '../../sample-backend';
import { read, resetSampleData, update } from '../../sample-backend/store';
import { decideInAnotherTab, inAnotherTab, signInAs, waitingRequest } from '../../sample-backend/testing';
import type { Role } from '../../shared/roles';
import { CodeCancelled, SessionContext, type StaffSession } from '../../shared/session';
import ApprovalsFeature from './index';
import WaitingCount from './WaitingCount';

const changeRavi = { action: 'change-role', personId: 'ravi', role: 'Viewer', reason: 'Ravi is changing teams' } as const;
const removeNia = { action: 'remove-access', personId: 'nia', reason: 'Nia has left the team' } as const;

function open(id: string, role: Role = 'Owner', withFreshCode: StaffSession['withFreshCode'] = (action) => action()) {
  signInAs(id);
  const session = { person: { id, name: id, role }, signOut: () => undefined, withFreshCode };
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

async function ask(owner: string, change: NewTeamRequest) {
  signInAs(owner);
  return requestTeamChange(change);
}

const showSample = (state: string) => window.history.replaceState(null, '', `/?sample=${state}`);
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const details = () => screen.findByRole('region', { name: 'Request' });
/** The heading of the open request is described by its status. */
const status = (text: string) =>
  waitFor(() => expect(screen.getByRole('heading', { level: 2 })).toHaveAccessibleDescription(text));
const rows = () => screen.getAllByRole('listitem').map((item) => item.textContent);

beforeEach(resetSampleData);

describe('waiting requests', () => {
  it('puts removals first and shows everything needed to decide', async () => {
    await ask('tomas', removeNia);
    await ask('tomas', changeRavi);
    open('mira');
    expect(await screen.findByText('3 for you to decide')).toBeVisible();
    expect(rows()).toEqual([
      expect.stringMatching(/^Remove access for Nia.*Team, asked by Tomas$/),
      expect.stringMatching(/^Change Ravi from Marketing to Viewer.*Team, asked by Tomas$/),
      expect.stringMatching(/^Reset two-step sign-in for Lena.*Yesterday.*Team, asked by Tomas$/),
    ]);
    const panel = within(await details());
    for (const text of ['Waiting', 'Now: Viewer', 'New: No access', 'Nia is signed out everywhere', 'Asked by Tomas, Owner', 'Nia has left the team']) {
      expect(panel.getByText(text)).toBeVisible();
    }
    expect(panel.getByRole('button', { name: 'Approve the removal' })).toBeVisible();
  });

  it('approves the chosen request, keeps it on screen with the result, and counts down', async () => {
    await ask('tomas', changeRavi);
    open('mira');
    await userEvent.click(await button(/^Change Ravi/));
    expect(screen.getByTestId('count')).toHaveTextContent('2 for you to decide');
    await userEvent.click(await button('Approve the role change'));

    const panel = within(await details());
    await status('Approved');
    expect(panel.getByRole('heading', { name: 'Change Ravi from Marketing to Viewer' })).toHaveFocus();
    expect(panel.getByText('Now: Viewer')).toBeVisible();
    expect(panel.getByText('Was: Marketing')).toBeVisible();
    expect(read().people.find((person) => person.id === 'ravi')?.role).toBe('Viewer');
    expect(rows()).toHaveLength(1);
    expect(screen.getByTestId('count')).toHaveTextContent('1 for you to decide');
  });

  it('declines without changing anything', async () => {
    open('mira');
    await userEvent.click(await button('Decline'));
    const panel = within(await details());
    await status('Declined');
    expect(panel.getByText('Nothing changed')).toBeVisible();
    expect(screen.getByText('No approvals waiting')).toBeVisible();
    expect(screen.getByTestId('count')).toBeEmptyDOMElement();
  });

  it('offers Withdraw, not Approve or Decline, on your own request', async () => {
    await ask('mira', removeNia);
    open('mira');
    expect(await screen.findByText('Someone else must approve this')).toBeVisible();
    expect(screen.getByText('Asked by you, Owner')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Approve/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Decline' })).not.toBeInTheDocument();
    expect(screen.getByText('1 for you to decide')).toBeVisible();
    await userEvent.click(await button('Withdraw'));
    await status('Withdrawn');
    await userEvent.click(await button('Decided'));
    expect(rows()).toEqual([expect.stringMatching(/Withdrawn by Mira$/)]);
  });

  it.each([
    [{ ...removeNia, personId: 'jon' }, 'Remove access for Jon'],
    [{ ...changeRavi, personId: 'jon' }, 'Change Jon from Operations to Viewer'],
  ] as const)('says why, and offers no buttons, when it is about you: %o', async (change, title) => {
    await ask('mira', change);
    update((data) => data.people.forEach((person) => person.id === 'jon' && (person.role = 'Owner')));
    open('jon');
    await userEvent.click(await button(new RegExp(`^${title}`)));
    expect(await screen.findByText('This is about you, so another Owner must decide it')).toBeVisible();
    const panel = within(await details());
    expect(panel.getByRole('heading', { name: title })).toBeVisible();
    expect(panel.queryAllByRole('button')).toEqual([]);
    // Only Lena's reset, not this one.
    expect(screen.getByText('1 for you to decide')).toBeVisible();
    expect(screen.getByTestId('count')).toHaveTextContent('1 for you to decide');
  });

  it('still offers Withdraw when you asked for your own removal', async () => {
    update((data) => data.people.forEach((person) => person.id === 'jon' && (person.role = 'Owner')));
    await ask('jon', { ...removeNia, personId: 'jon' });
    open('jon');
    await userEvent.click(await button('Withdraw'));
    await status('Withdrawn');
  });

  it('says that a removal cancels the other request, then shows it as cancelled', async () => {
    await ask('mira', { ...removeNia, personId: 'lena' });
    open('tomas');
    expect(await screen.findByText(/It is cancelled if you approve the removal/)).toBeVisible();
    await userEvent.click(await button('Approve the removal'));
    await status('Approved');
    await userEvent.click(await button('Decided'));
    await userEvent.click(await button(/^Reset two-step/));
    await status('Cancelled');
    expect(screen.getByText(/^Cancelled, because access for Lena was removed or Tomas is no longer an Owner/)).toBeVisible();
  });

  it('warns before approving a reset that leaves fewer than two Owners who can sign in', async () => {
    await ask('mira', { action: 'reset-sign-in', personId: 'tomas', reason: 'Lost phone' });
    update((data) => data.people.forEach((person) => person.id === 'jon' && (person.role = 'Owner')));
    open('jon');
    await button('Approve the reset');
    expect(screen.queryByText(/Fewer than two Owners/)).not.toBeInTheDocument();
    update((data) => data.people.forEach((person) => person.id === 'jon' && (person.authenticatorLinked = false)));
    window.dispatchEvent(new Event('focus'));
    expect(await screen.findByText('Fewer than two Owners can sign in after this')).toBeVisible();
    expect(await button('Approve the reset')).toBeVisible();
  });

  it('never swaps the open request when others arrive or are decided', async () => {
    open('mira');
    expect(await button('Approve the reset')).toBeVisible();
    await act(() => decideInAnotherTab('mira', 'request-lena-reset', 'decline'));
    await status('Declined');
    expect(screen.queryByRole('button', { name: /Approve/ })).not.toBeInTheDocument();
  });

  it('keeps acting on the open request when a removal arrives above it', async () => {
    open('mira');
    await button('Approve the reset');
    await act(() => inAnotherTab('tomas', (tab) => tab.requestTeamChange(removeNia)));
    await waitFor(() => expect(rows()[0]).toMatch(/^Remove access for Nia/));
    expect(await button('Approve the reset')).toBeVisible();
  });

  it('says what failed and that nothing changed', async () => {
    showSample('send-error');
    open('mira');
    await userEvent.click(await button('Approve the reset'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not approved. The dashboard did not answer. Nothing changed.');
    expect(waitingRequest('Lena').status).toBe('waiting');
    showSample('');
    await userEvent.click(await button('Approve the reset'));
    await status('Approved');
  });

  it('asks for the code through the session, and stays quiet when that is cancelled', async () => {
    open('mira', 'Owner', () => Promise.reject(new CodeCancelled()));
    await userEvent.click(await button('Approve the reset'));
    await waitFor(async () => expect(await button('Approve the reset')).toHaveAttribute('aria-disabled', 'false'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(waitingRequest('Lena').status).toBe('waiting');
  });
});

describe('the email with the link', () => {
  it('says when it was not sent, sends it again, and says that it went', async () => {
    showSample('email-fails');
    open('mira');
    await userEvent.click(await button('Approve the reset'));
    expect(await screen.findByText('The email was not sent')).toBeVisible();
    expect(screen.getByText(/Lena has no link yet. Send it again to lena@example.com. It can be used for 2[34] hours more./)).toBeVisible();
    const before = read().invites.at(-1)?.token;

    await userEvent.click(await button('Send again'));
    expect(await screen.findByRole('alert')).toHaveTextContent('The email was not sent this time either.');
    expect(read().audit.at(-1)?.what).toMatch(/^Asked to send the email again: /);
    expect(await button('Send again')).toHaveAttribute('aria-disabled', 'false');

    showSample('');
    await userEvent.click(await button('Send again'));
    expect(await screen.findByText('The email was sent')).toBeVisible();
    expect(screen.getByRole('heading', { level: 2 })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Send again' })).not.toBeInTheDocument();
    expect(read().invites.at(-1)).toMatchObject({ emailSent: true });
    expect(read().invites.at(-1)?.token).not.toBe(before);
  });

  it('offers nothing when it was sent', async () => {
    open('mira');
    await userEvent.click(await button('Approve the reset'));
    await status('Approved');
    expect(screen.queryByText(/The email was/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send again' })).not.toBeInTheDocument();
  });
});

it('does not say that nothing changed when the answer was lost', async () => {
  open('mira');
  const approve = await button('Approve the reset');
  const answer = window.fetch;
  vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
    init.method === 'POST' ? Promise.reject(new TypeError('Failed to fetch')) : answer(url, init),
  );
  await userEvent.click(approve);
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('this may or may not have been saved. Check before you try again.');
  expect(alert).not.toHaveTextContent('Nothing changed');
});

describe('undo', () => {
  it('asks for the old role with a reason, and then waits', async () => {
    const { id } = await ask('mira', changeRavi);
    signInAs('tomas');
    await approveRequest(id);
    open('mira');
    await userEvent.click(await button('Decided'));
    await userEvent.click(await button('Undo this change'));
    expect(screen.getByText('New: Marketing')).toBeVisible();
    const reason = screen.getByLabelText('Reason (required)');
    expect(reason).toHaveFocus();
    await userEvent.click(await button('Send for approval'));
    expect(reason).toHaveAccessibleDescription(/Write a reason/);
    await userEvent.type(reason, 'Ravi is staying');
    await userEvent.click(await button('Send for approval'));
    expect(await screen.findByText(/Undo has to wait/)).toBeVisible();
    expect(waitingRequest('Ravi')).toMatchObject({ newValue: 'Marketing', reason: 'Ravi is staying', askedBy: 'Mira' });
  });

  it('is not offered for a removal', async () => {
    const { id } = await ask('mira', removeNia);
    signInAs('tomas');
    await approveRequest(id);
    open('mira');
    await userEvent.click(await button('Decided'));
    expect(within(await details()).getByText('Now: No access')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Undo this change' })).not.toBeInTheDocument();
  });
});

describe('when there is nothing to show', () => {
  it('tells Operations why, and shows no count', async () => {
    open('jon', 'Operations');
    expect(await screen.findByText('No approvals waiting')).toBeVisible();
    expect(screen.getByText(/an Owner decides them. Only Owners see Team requests/)).toBeVisible();
    expect(screen.getByText('Nothing for you to decide')).toBeVisible();
    expect(screen.getByTestId('count')).toBeEmptyDOMElement();
  });

  it('shows Loading and no numbers', async () => {
    showSample('loading');
    open('mira');
    expect(await screen.findByRole('status')).toHaveTextContent('Loading');
    expect(document.body.textContent).not.toMatch(/\d/);
    expect(screen.getByTestId('count')).toBeEmptyDOMElement();
  });

  it('says what failed, and loads again', async () => {
    showSample('error');
    open('mira');
    expect(await screen.findByRole('alert')).toHaveTextContent('The approvals did not load');
    showSample('');
    await userEvent.click(await button('Try again'));
    expect(await button('Approve the reset')).toBeVisible();
  });
});
