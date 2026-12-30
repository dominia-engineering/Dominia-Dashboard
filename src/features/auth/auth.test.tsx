import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes, useLocation, type InitialEntry } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { read, resetSampleData, sessionCookie, update } from '../../sample-backend/store';
import { decideInAnotherTab, signInAs, waitingRequest } from '../../sample-backend/testing';
import { approveRequest, requestTeamChange } from '../../sample-backend';
import { useSession } from '../../shared/session';
import { AuthProvider, JoinPage, SignInPage, useAuth } from './index';

const MINUTE = 60_000;

function Inside() {
  const { session } = useAuth();
  if (session?.state !== 'signed-in') return <SignInPage />;
  return <Greeting />;
}

function Greeting() {
  const { person, signOut, withFreshCode } = useSession();
  return (
    <>
      <p>Hello {person.name}</p>
      <button onClick={signOut}>Sign out</button>
      <button
        onClick={() =>
          void withFreshCode(() => requestTeamChange({ action: 'remove-access', personId: 'nia', reason: 'Left' })).catch(
            () => undefined,
          )
        }
      >
        Send
      </button>
    </>
  );
}

/** What the address bar of a browser would show. */
function Address() {
  const { pathname, search, hash } = useLocation();
  return <span data-testid="address">{`${pathname}${search}${hash}`}</span>;
}

function open(path: InitialEntry = '/') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path="/sign-in" element={<SignInPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="*" element={<Inside />} />
        </Routes>
        <Address />
        <Link to="/join#sample-invite">Another link</Link>
      </AuthProvider>
    </MemoryRouter>,
  );
}

const button = (name: string) => screen.getByRole('button', { name });

async function enterPassword(password = 'field-desk-2026') {
  fireEvent.change(await screen.findByLabelText('Work email'), { target: { value: 'mira@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  await waitFor(() => expect(button('Continue')).toHaveAttribute('aria-disabled', 'false'));
  fireEvent.click(button('Continue'));
}

async function linkApp() {
  await userEvent.type(await screen.findByLabelText('From your authenticator app'), '417205');
  await userEvent.click(button('Link app'));
  await userEvent.click(await screen.findByLabelText('I have saved these'));
  await userEvent.click(button('Open the dashboard'));
}

beforeEach(resetSampleData);

describe('sign-in', () => {
  it('keeps the email and does not say which part was wrong', async () => {
    open();
    await enterPassword('wrong');
    expect(await screen.findByRole('alert')).toHaveTextContent(/^That did not match. Try again.$/);
    expect(screen.getByLabelText('Work email')).toHaveValue('mira@example.com');
    expect(screen.queryByRole('button', { name: /create/i })).not.toBeInTheDocument();
  });

  it.each(['//example.com/team', '/\\\\example.com'])('never leaves this site after sign-in: %s', async (from) => {
    signInAs('mira');
    open({ pathname: '/sign-in', state: { from } });
    expect(await screen.findByText('Hello Mira')).toBeInTheDocument();
  });

  it('puts an error beside each empty field and moves to the first', async () => {
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(screen.getByLabelText('Work email')).toHaveAccessibleDescription('Enter your work email.');
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('Enter your password.');
    await waitFor(() => expect(screen.getByLabelText('Work email')).toHaveFocus());
  });

  it('says sign-in is paused, and until when', async () => {
    open();
    for (let i = 0; i < 5; i++) await enterPassword('wrong');
    await screen.findByText('Sign-in is paused for this account.');
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Try again at \d\d:\d\d\./);
  });

  it('clears a wrong code and accepts the right one', async () => {
    open();
    await enterPassword();
    const code = await screen.findByLabelText('From your authenticator app');
    await userEvent.type(code, '12ab3456');
    expect(code).toHaveValue('123456');
    await userEvent.click(button('Sign in'));
    expect(await screen.findByRole('alert')).toHaveTextContent('That did not match. Try again.');
    expect(code).toHaveValue('');
    await userEvent.type(code, '417205{Enter}');
    expect(await screen.findByText('Hello Mira')).toBeVisible();
  });

  it('offers a recovery code, and an Owner when none is left', async () => {
    open();
    await enterPassword();
    await userEvent.click(await screen.findByRole('button', { name: 'Lost your phone?' }));
    expect(screen.getByText('Use a recovery code.')).toBeVisible();
    expect(screen.getByText('No code left? Ask an Owner for a reset.')).toBeVisible();
    await userEvent.type(screen.getByLabelText('Recovery code'), 'MIRA-1111{Enter}');

    expect(await screen.findByRole('heading', { name: 'Link your new phone' })).toBeVisible();
    expect(screen.queryByText('Hello Mira')).not.toBeInTheDocument();
    await linkApp();
    expect(await screen.findByText('Hello Mira')).toBeVisible();
  });

  it('shows the QR code and the key, in groups that are easy to type', async () => {
    open();
    await enterPassword();
    await userEvent.click(await screen.findByRole('button', { name: 'Lost your phone?' }));
    await userEvent.type(screen.getByLabelText('Recovery code'), 'MIRA-1111{Enter}');
    expect(await screen.findByRole('img', { name: /QR code/ })).toHaveAttribute('src', expect.stringMatching(/^data:image/));
    expect(screen.getByText('SAMP LEKE YFOR TEST')).toBeVisible();
  });

  it('does not speak of a lost phone at the first sign-in of an Owner', async () => {
    const answer = window.fetch;
    vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
      url.endsWith('/sign-in')
        ? Promise.resolve(Response.json({ pendingId: 'p', step: 'link', qrCode: 'data:image/png,', setupKey: 'KEY' }))
        : answer(url, init),
    );
    open();
    await enterPassword();
    expect(await screen.findByRole('heading', { name: 'Link your authenticator app' })).toBeVisible();
    expect(screen.queryByText(/You used a recovery code/)).not.toBeInTheDocument();
  });

  it.each([
    ['signed-out', /You were signed out/, 'status'],
    ['conflict', /already linked.*ask an Owner for a reset/, 'alert'],
    ['invalid', /The backend says why/, 'alert'],
  ])('explains %s while linking an app', async (code, text, role) => {
    const answer = window.fetch;
    vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
      url.endsWith('/link-authenticator')
        ? Promise.resolve(Response.json({ error: { code, message: 'The backend says why.' } }, { status: 400 }))
        : answer(url, init),
    );
    open();
    await enterPassword();
    await userEvent.click(await screen.findByRole('button', { name: 'Lost your phone?' }));
    await userEvent.type(screen.getByLabelText('Recovery code'), 'MIRA-1111{Enter}');
    await userEvent.type(await screen.findByLabelText('From your authenticator app'), '417205{Enter}');
    expect(await screen.findByRole(role)).toHaveTextContent(text);
  });

  it('says what to do about a forgotten password', async () => {
    open();
    expect(await screen.findByText('Forgot your password? Ask an Owner for a reset.')).toBeVisible();
  });
});

describe('joining', () => {
  it('goes from the invite to the dashboard, and shows the codes only after linking', async () => {
    const user = userEvent.setup();
    open('/join#sample-invite');
    await user.click(await screen.findByRole('button', { name: 'Set up account' }));
    await user.type(screen.getByLabelText('New password'), 'short');
    await user.click(button('Continue'));
    expect(screen.getByLabelText('New password')).toHaveAccessibleDescription(/Use at least 12 characters/);
    await user.clear(screen.getByLabelText('New password'));
    await user.type(screen.getByLabelText('New password'), 'a long password');
    await user.type(screen.getByLabelText('Repeat the password'), 'a long password');
    await user.click(button('Continue'));
    await user.type(await screen.findByLabelText('From your authenticator app'), '417205');
    await user.click(button('Link app'));

    expect(await screen.findByRole('heading', { name: 'Save your recovery codes' })).toHaveFocus();
    const shown = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(shown).toEqual(read().people.find((person) => person.id === 'sam')?.recoveryCodes);
    await user.click(button('Copy'));
    expect(await navigator.clipboard.readText()).toBe(shown.join('\n'));

    await user.click(button('Open the dashboard'));
    expect(screen.getByLabelText('I have saved these')).toHaveAccessibleDescription(/tick this box/);
    await user.click(screen.getByLabelText('I have saved these'));
    await user.click(button('Open the dashboard'));
    expect(await screen.findByText('Hello Sam')).toBeVisible();
  });

  it('shows the invited role, the email and the time left', async () => {
    open('/join#sample-invite');
    expect(await screen.findByText('Support')).toBeVisible();
    expect(screen.getByLabelText('Work email')).toHaveValue('sam@example.com');
    expect(screen.getByText('Invite expires in 23 hours')).toBeVisible();
  });

  it('takes the secret out of the address bar at once, and still sets up the account', async () => {
    open('/join#sample-invite');
    expect(await screen.findByLabelText('Work email')).toHaveValue('sam@example.com');
    expect(screen.getByTestId('address')).toHaveTextContent(/^\/join$/);
    await userEvent.click(button('Set up account'));
    await userEvent.type(screen.getByLabelText('New password'), 'a long password');
    await userEvent.type(screen.getByLabelText('Repeat the password'), 'a long password');
    await userEvent.click(button('Continue'));
    await linkApp();
    expect(await screen.findByText('Hello Sam')).toBeVisible();
  });

  it('sends the secret only in the body of a call', async () => {
    const answer = window.fetch;
    const addresses: string[] = [];
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      addresses.push(url);
      return answer(url, init);
    });
    open('/join#sample-invite');
    await screen.findByLabelText('Work email');
    expect(addresses.some((url) => url.endsWith('/open-invite'))).toBe(true);
    expect(addresses.join()).not.toContain('sample-invite');
  });

  it('says what to do when the page is loaded again without the secret', async () => {
    open('/join');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Open the link from your email again.');
    expect(screen.queryByRole('button', { name: 'Set up account' })).not.toBeInTheDocument();
  });

  it('starts over when another link is opened in the same tab', async () => {
    open('/join#sample-expired');
    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('link', { name: 'Another link' }));
    expect(await screen.findByLabelText('Work email')).toHaveValue('sam@example.com');
    expect(screen.getByTestId('address')).toHaveTextContent(/^\/join$/);
  });

  it('says an invite has expired', async () => {
    open('/join#sample-expired');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('This invite has expired.');
    expect(alert).toHaveTextContent('Ask an Owner for a new one.');
  });
});

describe('a reset link', () => {
  async function resetJon() {
    signInAs('tomas');
    await requestTeamChange({ action: 'reset-sign-in', personId: 'jon', reason: 'Forgot the password' });
    signInAs('mira');
    await approveRequest(waitingRequest('Jon').id);
    sessionCookie.clear();
    return `/join#${read().invites[0]?.token}`;
  }

  it('sets a new password and links an app on the joining screens', async () => {
    open(await resetJon());
    expect(await screen.findByRole('heading', { name: 'Set up sign-in again' })).toBeVisible();
    expect(screen.getByLabelText('Work email')).toHaveValue('jon@example.com');
    expect(screen.getByText(/^Link expires in 2[34] hours$/)).toBeVisible();
    await userEvent.click(button('Start'));
    await userEvent.type(screen.getByLabelText('New password'), 'a brand new password');
    await userEvent.type(screen.getByLabelText('Repeat the password'), 'a brand new password');
    await userEvent.click(button('Continue'));
    await linkApp();
    expect(await screen.findByText('Hello Jon')).toBeVisible();
  });

  it('says when it has expired', async () => {
    const path = await resetJon();
    update((data) => data.invites.forEach((invite) => (invite.expiresAt = Date.now())));
    open(path);
    const alert = await screen.findByRole('alert');
    expect(screen.getByRole('heading', { name: 'Set up sign-in again' })).toBeVisible();
    expect(alert).toHaveTextContent('This reset link has expired.');
    expect(alert).toHaveTextContent('Ask an Owner for a new one.');
  });
});

describe('time limits on screen', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: new Date(2026, 11, 28, 12) });
    resetSampleData();
    signInAs('mira');
  });

  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  it('warns 2 minutes before the idle sign-out, then signs out and says why', async () => {
    open();
    await screen.findByText('Hello Mira');
    await pass(27 * MINUTE + 59_000);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await pass(2_000);
    expect(screen.getByRole('dialog', { name: 'Are you still there?' })).toBeInTheDocument();
    await pass(2 * MINUTE);
    expect(screen.getByRole('status')).toHaveTextContent('You were signed out to keep the dashboard safe.');
  });

  it('signs out by itself at the end when the backend does not answer', async () => {
    open();
    await screen.findByText('Hello Mira');
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    await pass(29 * MINUTE);
    expect(screen.getByText('Hello Mira')).toBeInTheDocument();
    await pass(2 * MINUTE);
    expect(screen.getByRole('status')).toHaveTextContent('You were signed out to keep the dashboard safe.');
  });

  it('never keeps someone signed in by loading pages', async () => {
    open();
    await screen.findByText('Hello Mira');
    const before = read().sessions.at(-1)?.lastActiveAt;
    await pass(10 * MINUTE);
    window.dispatchEvent(new Event('focus'));
    await pass(MINUTE);
    expect(read().sessions.at(-1)?.lastActiveAt).toBe(before);
  });

  it('stays signed in when asked to', async () => {
    open();
    await screen.findByText('Hello Mira');
    await pass(29 * MINUTE);
    fireEvent.keyDown(window, { key: 'Tab' });
    await pass(1_000);
    fireEvent.click(button('Stay signed in'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await pass(27 * MINUTE);
    expect(screen.getByText('Hello Mira')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('counts activity', async () => {
    open();
    await screen.findByText('Hello Mira');
    await pass(20 * MINUTE);
    fireEvent.pointerDown(window);
    await pass(20 * MINUTE);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Hello Mira')).toBeInTheDocument();
  });

  it('asks for the code again before a change when it is over 10 minutes old', async () => {
    open();
    await screen.findByText('Hello Mira');
    await pass(11 * MINUTE);
    fireEvent.click(button('Send'));
    expect(await screen.findByRole('dialog', { name: 'Enter your code' })).toBeInTheDocument();
    expect(read().requests).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('From your authenticator app'), { target: { value: '417205' } });
    fireEvent.click(button('Confirm'));
    await waitFor(() => expect(waitingRequest('Nia').askedBy).toBe('Mira'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sends nothing when the code question is cancelled', async () => {
    open();
    await screen.findByText('Hello Mira');
    await pass(11 * MINUTE);
    button('Send').focus();
    fireEvent.click(button('Send'));
    await screen.findByRole('dialog');
    fireEvent.click(button('Cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(button('Send')).toHaveFocus();
    expect(read().requests).toHaveLength(1);
  });
});

it('says so when signing out got no answer, and signs out on Try again', async () => {
  signInAs('mira');
  open();
  await screen.findByText('Hello Mira');
  const answer = window.fetch;
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
  fireEvent.click(button('Sign out'));
  expect(await screen.findByRole('dialog', { name: 'You are still signed in' })).toBeInTheDocument();
  expect(screen.getByText('Hello Mira')).toBeInTheDocument();
  vi.stubGlobal('fetch', answer);
  fireEvent.click(button('Try again'));
  expect(await screen.findByLabelText('Work email')).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('does not bring an old code question back after signing in again', async () => {
  signInAs('mira');
  update((data) => data.sessions.forEach((session) => (session.lastCodeAt = 0)));
  open();
  await screen.findByText('Hello Mira');
  fireEvent.click(button('Send'));
  await screen.findByRole('dialog', { name: 'Enter your code' });
  update((data) => data.sessions.forEach((session) => (session.ended = 'time-limit')));
  window.dispatchEvent(new Event('focus'));
  await enterPassword();
  await userEvent.type(await screen.findByLabelText('From your authenticator app'), '417205{Enter}');
  expect(await screen.findByText('Hello Mira')).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('goes to sign-in when saving the recovery codes took too long, because the app is already linked', async () => {
  open('/join#sample-invite');
  await userEvent.click(await screen.findByRole('button', { name: 'Set up account' }));
  await userEvent.type(screen.getByLabelText('New password'), 'a long password');
  await userEvent.type(screen.getByLabelText('Repeat the password'), 'a long password');
  await userEvent.click(button('Continue'));
  await userEvent.type(await screen.findByLabelText('From your authenticator app'), '417205');
  await userEvent.click(button('Link app'));
  await screen.findByRole('heading', { name: 'Save your recovery codes' });
  update((data) => data.pending.forEach((pending) => (pending.createdAt = 0)));
  await userEvent.click(screen.getByLabelText('I have saved these'));
  await userEvent.click(button('Open the dashboard'));
  expect(await screen.findByRole('heading', { name: 'Staff sign-in' })).toBeVisible();
});

it('signs a removed person out at once, with no next step', async () => {
  // A third Owner, because two must remain.
  update((data) => data.people.forEach((person) => person.id === 'jon' && (person.role = 'Owner')));
  signInAs('tomas');
  await requestTeamChange({ action: 'remove-access', personId: 'mira', reason: 'Left' });
  signInAs('mira');
  open();
  await screen.findByText('Hello Mira');
  await act(() => decideInAnotherTab('jon', waitingRequest('Mira').id, 'approve'));
  expect(await screen.findByRole('status')).toHaveTextContent(/^This account no longer has access.$/);
});
