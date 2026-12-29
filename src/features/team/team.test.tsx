import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { read, resetSampleData } from '../../sample-backend/store';
import { decideInAnotherTab, inAnotherTab, signInAs, waitingRequest } from '../../sample-backend/testing';
import { SessionContext, type StaffSession } from '../../shared/session';
import TeamFeature from './index';

const session: StaffSession = {
  person: { id: 'mira', name: 'Mira', role: 'Owner' },
  signOut: () => undefined,
  withFreshCode: (action) => action(),
};

function open(path = '/team') {
  render(
    <SessionContext.Provider value={session}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/team/*" element={<TeamFeature />} />
        </Routes>
      </MemoryRouter>
    </SessionContext.Provider>,
  );
}

const showSample = (state: string) => window.history.replaceState(null, '', `/?sample=${state}`);
const row = async (name: string) => (await screen.findByRole('rowheader', { name })).closest('tr') as HTMLElement;

beforeEach(() => {
  resetSampleData();
  signInAs('mira');
});

describe('the staff list', () => {
  it('matches the rows in the HTML design', async () => {
    open();
    await row('Mira');
    const rows = screen.getAllByRole('row').slice(1);
    const cells = rows.map((item) =>
      [...item.children].filter((_, index) => index !== 3).map((cell) => cell.textContent),
    );
    expect(cells).toEqual([
      ['Mira', 'Owner', 'Active', 'You'],
      ['Tomas', 'Owner', 'Active', 'Remove access'],
      ['Jon', 'Operations', 'Active', 'Remove access'],
      ['Lena', 'Moderator', 'Waiting for approval', ''],
      ['Ravi', 'Marketing', 'Active', 'Remove access'],
      ['Asha', 'Support', 'Active', 'Remove access'],
      ['Nia', 'Viewer', 'Active', 'Remove access'],
    ]);
    expect(within(await row('Mira')).getByText('Now')).toBeVisible();
    expect(within(await row('Nia')).getByText('3 days ago')).toBeVisible();
    expect(screen.getByText('Monthly access check: due in 6 days')).toBeVisible();
  });

  it('shows Loading in the table, and no numbers', async () => {
    showSample('loading');
    open();
    expect(await screen.findByRole('status')).toHaveTextContent('Loading');
    expect(screen.getByRole('columnheader', { name: 'Last sign-in' })).toBeVisible();
    expect(document.body.textContent).not.toMatch(/\d/);
  });

  it('says what failed, and loads again on Try again', async () => {
    showSample('error');
    open();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The team list did not load');
    expect(alert).toHaveTextContent('Nothing changed.');
    showSample('');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await row('Tomas')).toBeVisible();
  });

  it('says why it is empty', async () => {
    showSample('empty');
    open();
    expect(await screen.findByText('Nobody here yet')).toBeVisible();
    expect(screen.getByText('People appear here after an Owner invites them.')).toBeVisible();
  });
});

describe('a person', () => {
  it('shows role, sign-in history and the three actions', async () => {
    open();
    await userEvent.click(await screen.findByRole('link', { name: 'Jon' }));
    expect(await screen.findByRole('heading', { name: 'Jon' })).toHaveFocus();
    expect(screen.getByText('Operations')).toBeVisible();
    expect(screen.getAllByText('Authenticator code')).toHaveLength(2);
    for (const name of ['Change role', 'Reset sign-in', 'Remove access']) {
      expect(screen.getByRole('link', { name })).toBeVisible();
    }
  });

  it('offers only a removal while another request is waiting', async () => {
    open('/team/people/lena');
    expect(await screen.findByText('Reset two-step sign-in for Lena')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent(/Asked by Tomas, Yesterday, 16:20/);
    expect(screen.queryByRole('link', { name: 'Change role' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Remove access' }));
    expect(await screen.findByText(/It is cancelled if the removal is approved first/)).toBeVisible();
    await userEvent.type(screen.getByLabelText('Reason (required)'), 'Left the team');
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    await waitFor(() => expect(screen.getAllByRole('status')).toHaveLength(2));
    expect(screen.queryByRole('link', { name: 'Remove access' })).not.toBeInTheDocument();
  });

  it('refuses a removal that leaves fewer than two Owners, and says why', async () => {
    open('/team/people/tomas/remove-access');
    await userEvent.type(await screen.findByLabelText('Reason (required)'), 'Leaving');
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Your request was not sent. At least two active Owners must remain, because .* Nothing changed./,
    );
  });

  it('warns before a reset that leaves fewer than two Owners who can sign in, but allows it', async () => {
    open('/team/people/tomas/reset-sign-in');
    expect(await screen.findByText('Fewer than two Owners can sign in after this')).toBeVisible();
    expect(screen.getByText(/Nobody can approve anything until Tomas has set up sign-in again/)).toBeVisible();
    await userEvent.type(screen.getByLabelText('Reason (required)'), 'Lost phone');
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    expect(await screen.findByText(/Waiting for approval. Asked by Mira/)).toBeVisible();
  });

  it('does not warn about the reset of anyone else', async () => {
    open('/team/people/jon/reset-sign-in');
    await screen.findByLabelText('Reason (required)');
    expect(screen.queryByText(/Fewer than two Owners/)).not.toBeInTheDocument();
  });

  it('keeps other forms closed while a request is waiting', async () => {
    open('/team/people/lena/change-role');
    expect(await screen.findByText(/already waiting for approval/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Send for approval' })).not.toBeInTheDocument();
  });

  it('says so when nobody has that address', async () => {
    open('/team/people/nobody');
    expect(await screen.findByText('Not on the team')).toBeVisible();
  });
});

describe('asking for a change', () => {
  const actions = [
    { path: 'change-role', oldValue: 'Operations', newValue: 'Support', affected: 'Jon is affected' },
    { path: 'reset-sign-in', oldValue: 'Password set and authenticator app linked', newValue: 'Must set a new password and link an authenticator app again', affected: 'Jon is signed out everywhere' },
    { path: 'remove-access', oldValue: 'Operations', newValue: 'No access', affected: 'Jon is signed out everywhere' },
  ];

  it.each(actions)('$path shows the same old and new values that are recorded', async ({ path, oldValue, newValue, affected }) => {
    const user = userEvent.setup();
    open(`/team/people/jon/${path}`);
    const send = await screen.findByRole('button', { name: 'Send for approval' });
    if (path === 'change-role') await user.click(screen.getByLabelText('Support'));
    expect(screen.getByText(`Now: ${oldValue}`)).toBeVisible();
    expect(screen.getByText(`New: ${newValue}`)).toBeVisible();
    expect(screen.getByText(affected)).toBeVisible();

    await user.click(send);
    const reason = screen.getByLabelText('Reason (required)');
    expect(reason).toHaveAccessibleDescription(/Write a reason/);
    await waitFor(() => expect(reason).toHaveFocus());
    expect(read().requests).toHaveLength(1);

    await user.type(reason, 'Because');
    await user.click(send);
    expect(await screen.findByText(/Waiting for approval. Asked by Mira/)).toBeVisible();
    expect(waitingRequest('Jon')).toMatchObject({ oldValue, newValue, reason: 'Because' });
  });

  it('checks an invite, sends it and shows it as waiting', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('link', { name: 'Invite person' }));
    await user.click(await screen.findByRole('button', { name: 'Send for approval' }));
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Enter a name.');
    expect(screen.getByLabelText('Work email')).toHaveAccessibleDescription('Enter a full email address.');
    expect(screen.getByRole('group', { name: 'Role' })).toHaveAccessibleDescription('Choose a role.');

    await user.type(screen.getByLabelText('Name'), 'Omar');
    await user.type(screen.getByLabelText('Work email'), 'omar@example.com');
    await user.click(screen.getByLabelText('Viewer'));
    await user.type(screen.getByLabelText('Reason (required)'), 'New analyst');
    await user.click(screen.getByRole('button', { name: 'Send for approval' }));
    expect(await screen.findByText('You asked to invite Omar as Viewer.')).toBeVisible();
    expect(within(await row('Omar')).getByText('Waiting for approval')).toBeVisible();

    await act(() => decideInAnotherTab('tomas', waitingRequest('Omar').id, 'approve'));
    expect(await within(await row('Omar')).findByText('Invite sent')).toBeVisible();
    expect(within(await row('Omar')).getByText(/Expires in 2[34] hours/)).toBeVisible();
  });

  it('keeps the reason and offers Try again when sending fails', async () => {
    showSample('send-error');
    open('/team/people/jon/remove-access');
    await userEvent.type(await screen.findByLabelText('Reason (required)'), 'Left');
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your request was not sent.');
    expect(screen.getByRole('alert')).toHaveTextContent('Nothing changed.');
    expect(screen.getByLabelText('Reason (required)')).toHaveValue('Left');
    showSample('');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/Asked by Mira/)).toBeVisible();
  });
});

it('shows an invite or reset link that was not emailed, and where to send it again', async () => {
  showSample('email-fails');
  await decideInAnotherTab('mira', waitingRequest('Lena').id, 'approve');
  open();
  await userEvent.click(await screen.findByRole('link', { name: 'Lena' }));
  expect(await screen.findByText('Reset link not sent')).toBeVisible();
  expect(screen.getByText(/Lena has no link yet. To send it again, open Approvals, then Decided./)).toBeVisible();
});

it('keeps a half-written reason when a later load gets no answer, and shows a real change', async () => {
  open('/team/people/jon/remove-access');
  await userEvent.type(await screen.findByLabelText('Reason (required)'), 'Left the');
  showSample('error');
  act(() => void window.dispatchEvent(new Event('focus')));
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(screen.getByLabelText('Reason (required)')).toHaveValue('Left the');
  showSample('');
  await act(() => inAnotherTab('tomas', (tab) => tab.requestTeamChange({ action: 'remove-access', personId: 'jon', reason: 'Left' })));
  expect(await screen.findByText(/already waiting for approval/)).toBeVisible();
});

describe('when another Owner decides', () => {
  it('updates the list after an approval', async () => {
    open();
    expect(within(await row('Lena')).getByText('Waiting for approval')).toBeVisible();
    await signInAsAskerAndDecide('approve');
    expect(await within(await row('Lena')).findByText('Reset link sent')).toBeVisible();
  });

  it('updates the list after a decline', async () => {
    open();
    await row('Lena');
    await signInAsAskerAndDecide('decline');
    expect(await within(await row('Lena')).findByRole('link', { name: 'Remove access for Lena' })).toBeVisible();
  });

  // Tomas asked for Lena's reset, so Mira decides it, here from a second tab.
  const signInAsAskerAndDecide = (decision: 'approve' | 'decline') =>
    act(() => decideInAnotherTab('mira', waitingRequest('Lena').id, decision));
});
