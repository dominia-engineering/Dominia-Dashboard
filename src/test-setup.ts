import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, vi } from 'vitest';
import { answer } from './sample-backend/http';

// Waits end as soon as the screen is ready. The limit only matters on a slow or busy computer.
configure({ asyncUtilTimeout: 5_000 });

// jsdom has no crypto.subtle, which the sample backend uses to hash passwords.
if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
}

// jsdom does not open <dialog> elements. The focus trap and Escape are checked in a real browser.
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
  this.removeAttribute('open');
};

beforeEach(() => {
  // The screens use their real api.ts files; only the server behind them is a stand-in.
  vi.stubGlobal('fetch', answer);
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
