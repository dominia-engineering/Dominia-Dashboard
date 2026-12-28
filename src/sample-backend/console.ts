import { read, resetSampleData } from './store';

/** Tools for the browser console, described in the README. */
const tools = {
  /** Puts the original sample data back and signs everyone out. */
  reset: resetSampleData,
  /** The invite and reset links a real backend would email. */
  inviteLinks: () =>
    read()
      .invites.filter((invite) => !invite.used)
      .map((invite) => `${window.location.origin}/join/${invite.token}`),
};

declare global {
  interface Window {
    dominiaSample: typeof tools;
  }
}

window.dominiaSample = tools;
