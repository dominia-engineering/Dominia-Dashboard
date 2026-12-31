import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetSampleData, update } from '../sample-backend/store';
import { signInAs } from '../sample-backend/testing';
import { App } from './App';
import { FEATURES } from './features';

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App features={FEATURES} />
    </MemoryRouter>,
  );
}

beforeEach(resetSampleData);

// Skipped when someone removes the feature.
describe.skipIf(!FEATURES.some(({ route }) => route === '/app-config'))('App config', () => {
  it.each([
    ['mira', 'Owner'],
    ['jon', 'Operations'],
  ])('opens for %s (%s), from the menu and by its address', async (id) => {
    signInAs(id);
    open('/app-config');
    expect(await screen.findByRole('heading', { level: 1, name: 'App config' })).toBeVisible();
    expect(await screen.findByRole('link', { name: 'Chat' })).toBeVisible();
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'App config' })).toHaveAttribute('aria-current', 'page');
  });

  it('asks for a new name of a territory with a fresh code, and an Owner sees the number in the menu', async () => {
    signInAs('jon');
    update((data) => data.sessions.forEach((session) => (session.lastCodeAt = 0)));
    open('/app-config');
    await userEvent.click(await screen.findByRole('link', { name: 'Territory names' }));
    await userEvent.type(await screen.findByRole('searchbox'), 'north');
    await userEvent.click(await screen.findByRole('button', { name: 'North Gate' }));
    await userEvent.type(screen.getByLabelText('New name (required)'), 'South Gate');
    await userEvent.type(screen.getByLabelText('Reason (required)'), 'It is in the south');
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    const question = within(await screen.findByRole('dialog', { name: 'Enter your code' }));
    await userEvent.type(question.getByRole('textbox'), '417205');
    await userEvent.click(question.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('You asked to rename North Gate to South Gate')).toBeVisible();
    await userEvent.click(screen.getByRole('link', { name: 'Open Approvals' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Rename North Gate to South Gate' })).toBeVisible();
    cleanup();

    signInAs('mira');
    open('/app-config/territories');
    expect(await screen.findByRole('searchbox')).toBeVisible();
    expect(await screen.findByRole('link', { name: /^Approvals.*to decide$/ })).toHaveTextContent('Approvals 2 for you to decide');
  });

  it('loads the menu number again after asking', async () => {
    signInAs('mira');
    open('/app-config/territories');
    const answer = window.fetch;
    const server = vi.fn<typeof fetch>((input, init) => answer(input, init));
    await userEvent.type(await screen.findByRole('searchbox'), 'north');
    await userEvent.click(await screen.findByRole('button', { name: 'North Gate' }));
    await userEvent.type(screen.getByLabelText('New name (required)'), 'South Gate');
    await userEvent.type(screen.getByLabelText('Reason (required)'), 'Test');
    vi.stubGlobal('fetch', server);
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    await screen.findByText('You asked to rename North Gate to South Gate');
    expect(server.mock.calls.map(([input]) => input)).toEqual(expect.arrayContaining(['/admin/approvals', '/admin/territories?search=north']));
  });

  it.each([
    ['asha', 'Support'],
    ['lena', 'Moderator'],
    ['ravi', 'Marketing'],
    ['nia', 'Viewer'],
  ])('is closed for %s (%s), also its other pages, and asks the backend for nothing', async (id) => {
    signInAs(id);
    const answer = window.fetch;
    const server = vi.fn<typeof fetch>((input, init) => answer(input, init));
    vi.stubGlobal('fetch', server);
    for (const path of ['/app-config/features.chat', '/app-config/territories']) {
      open(path);
      expect(await screen.findByRole('heading', { name: 'You cannot open this page' })).toBeVisible();
      expect(screen.queryByRole('link', { name: 'App config' })).toBeNull();
      cleanup();
    }
    expect(server.mock.calls.filter(([input]) => /app-config|territories/.test(String(input)))).toEqual([]);
  });
});
