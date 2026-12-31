import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetSampleData } from '../sample-backend/store';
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

  it.each([
    ['asha', 'Support'],
    ['lena', 'Moderator'],
    ['ravi', 'Marketing'],
    ['nia', 'Viewer'],
  ])('is closed for %s (%s), also the page of a setting, and asks the backend for nothing', async (id) => {
    signInAs(id);
    const answer = window.fetch;
    const server = vi.fn<typeof fetch>((input, init) => answer(input, init));
    vi.stubGlobal('fetch', server);
    open('/app-config/features.chat');
    expect(await screen.findByRole('heading', { name: 'You cannot open this page' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'App config' })).toBeNull();
    expect(server.mock.calls.filter(([input]) => String(input).includes('app-config'))).toEqual([]);
  });
});
