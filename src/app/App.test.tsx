import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetSampleData } from '../sample-backend/store';
import { signInAs } from '../sample-backend/testing';
import { App } from './App';
import type { Feature } from './feature';

const page = (content: ReactNode) => () => Promise.resolve({ default: () => content });

// Stand-in pages, so these tests keep passing when any real feature is deleted.
const FEATURES: Feature[] = [
  { name: 'Staff', section: 'People', icon: 'person', route: '/staff', roles: ['Owner'], load: page(<h1>Staff page</h1>) },
  { name: 'Shifts', section: 'Work', icon: 'person', route: '/shifts', roles: ['Owner', 'Operations'], load: page(<h1>Shifts page</h1>) },
];

function open(path: string, features = FEATURES) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App features={features} />
    </MemoryRouter>,
  );
}

beforeEach(resetSampleData);

describe('roles', () => {
  it('shows an Owner every page in the menu, with their name and role', async () => {
    signInAs('mira');
    open('/');
    expect(await screen.findByRole('heading', { name: 'Staff page' })).toBeVisible();
    const menu = screen.getByRole('navigation');
    expect(within(menu).getByText('Mira (Owner)')).toBeInTheDocument();
    expect(within(menu).getByRole('link', { name: 'Staff' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(within(menu).getByRole('button', { name: 'Work' }));
    await userEvent.click(within(menu).getByRole('link', { name: 'Shifts' }));
    expect(await screen.findByRole('heading', { name: 'Shifts page' })).toBeVisible();
  });

  it('hides pages from other roles and blocks their address', async () => {
    signInAs('jon');
    open('/staff');
    expect(await screen.findByRole('heading', { name: 'You cannot open this page' })).toBeVisible();
    expect(screen.queryByText('Staff page')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Staff' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Go to Shifts' }));
    expect(await screen.findByRole('heading', { name: 'Shifts page' })).toBeVisible();
  });

  it('tells a role without pages so', async () => {
    signInAs('nia');
    open('/');
    expect(await screen.findByText('Nothing for Viewer yet')).toBeVisible();
  });

  it('still works with no features at all', async () => {
    signInAs('mira');
    open('/', []);
    expect(await screen.findByText('Nothing for Owner yet')).toBeVisible();
  });
});

it('says when the backend does not answer, and loads on Try again', async () => {
  signInAs('mira');
  const answer = window.fetch;
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
  open('/');
  expect(await screen.findByRole('alert')).toHaveTextContent('The dashboard did not load');
  vi.stubGlobal('fetch', answer);
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('heading', { name: 'Staff page' })).toBeVisible();
});

describe('a number in the menu', () => {
  const withBadge = (badge: Feature['badge']) => FEATURES.map((item) => (item.name === 'Staff' ? { ...item, badge } : item));

  it('is drawn by the feature itself', async () => {
    signInAs('mira');
    open('/', withBadge(page('3 new')));
    expect(await screen.findByRole('link', { name: 'Staff 3 new' })).toBeInTheDocument();
  });

  it('never breaks the menu when it cannot load', async () => {
    signInAs('mira');
    open('/', withBadge(() => Promise.reject(new Error('offline'))));
    expect(await screen.findByRole('heading', { name: 'Staff page' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Staff' })).toBeInTheDocument();
  });
});

describe('signing in and out', () => {
  async function signIn() {
    await userEvent.type(await screen.findByLabelText('Work email'), 'mira@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'field-desk-2026');
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await userEvent.type(await screen.findByLabelText('From your authenticator app'), '417205');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  }

  it('goes to sign-in first, then back to the same page', async () => {
    open('/shifts');
    await signIn();
    expect(await screen.findByRole('heading', { name: 'Shifts page' })).toBeVisible();
  });

  it('signs out from the menu without a warning message', async () => {
    signInAs('mira');
    open('/shifts');
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Staff sign-in' })).toBeVisible();
    await waitFor(() => expect(screen.queryByText(/signed out to keep/)).not.toBeInTheDocument());
    await signIn();
    expect(await screen.findByRole('heading', { name: 'Staff page' })).toBeVisible();
  });

  it('still returns to an address opened after signing out', async () => {
    signInAs('mira');
    open('/staff');
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    await screen.findByRole('heading', { name: 'Staff sign-in' });
    cleanup();
    open('/shifts');
    await signIn();
    expect(await screen.findByRole('heading', { name: 'Shifts page' })).toBeVisible();
  });
});
