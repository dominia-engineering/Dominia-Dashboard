# Dominia staff dashboard

A website for Dominia staff. This is Phase 1: Sign in, Team, Approvals and Audit log.

**This is not real security.** Everything runs in your browser with made-up data. Sign-in, codes and roles are imitations until a real backend exists. Do not put this version on the internet, and do not type a real password into it.

## Run it

You need Node 20.19 or newer.

```
npm install
npm run dev
```

Open http://localhost:5180.

| Command | What it does |
|---|---|
| `npm run typecheck` | Checks the types |
| `npm run lint` | Checks the code, including which part may import which |
| `npm test` | Runs all tests |
| `npm run build` | Checks the types and builds into `dist/` |

## Sample logins

Password: `field-desk-2026`. The 6-digit code is always `417205`.

| Email | Role |
|---|---|
| mira@example.com | Owner |
| tomas@example.com | Owner |
| jon@example.com | Operations |

To act as two people at once, sign in as someone else in a second tab. To start again, press F12, open Console and run `dominiaSample.reset()`.

## How it is organised

```
src/
  app/              startup, routes, menu, feature list
  features/         one folder per feature: auth, team, approvals, audit-log
  shared/           buttons, tables, forms, styles, roles, time limits
  sample-backend/   sample data and every rule; replaced by the real backend later
eslint/             the rule that keeps these parts separate
```

## Add or remove a feature

- **Add:** make a folder in `src/features/`, then add one line to `src/app/features.ts`.
- **Remove:** delete its folder and its line in `src/app/features.ts`.

`auth` cannot be removed. Features may not import from each other; `npm run lint` checks this.

<!--
More detail for developers. GitHub hides this part; open the file to read it.

## Sample logins, in full

Password for all three: `field-desk-2026`. The 6-digit code is always `417205`.

| Email | Role | Recovery codes, one use each |
|---|---|---|
| mira@example.com | Owner | MIRA-1111, MIRA-2222 |
| tomas@example.com | Owner | TOMA-1111, TOMA-2222 |
| jon@example.com | Operations | JONO-1111, JONO-2222 |

Owners and Operations start on Approvals. Jon can open only that page, and it is empty for now: only Owners decide Team requests.

**Two people at once:** open a second tab and sign in as someone else. Each tab has its own sign-in, and both share the same data.

**Start again:** press F12, open Console, and run `dominiaSample.reset()`. This restores the sample data and signs everyone out. If you used an earlier version, the data starts fresh by itself.

## Try a full change

1. Sign in as Mira. Open Team, then Ravi, then Change role. Choose a role, write a reason and press Send for approval.
2. In a second tab, sign in as Tomas. The request is in Approvals. Press Approve the role change.
3. Mira's tab updates by itself. Both steps are in the Audit log, with the old and new values.

**Invite and reset links:** a real backend would email these. Here, after the invite or reset is approved, press F12, open Console, and run `dominiaSample.inviteLinks()`.

## Rules worth knowing

- Nobody approves their own request. You can withdraw it.
- At least two active Owners must remain. A removal or role change that breaks this is refused when it is sent, and again when it is approved.
- A removal can be sent while another request about the same person waits. If the removal is approved, the other request is cancelled.
- A reset clears the password, the authenticator app and the recovery codes. The person gets a 24-hour link to set them up again.
- After signing in with a recovery code, the person must link a new phone first.
- Undo is offered for an approved role change that is still in effect. It is a new request and needs approval.

## See each state

Add the ending to the address and press Enter.

| State | Address |
|---|---|
| Loading | `/team?sample=loading` |
| Did not load | `/team?sample=error` |
| The same for the other pages | `/approvals` or `/audit-log` with `?sample=loading`, `error` or `empty` |
| Empty staff list | `/team?sample=empty` |
| Empty sign-in history | `/team/people/jon?sample=empty` |
| A request is waiting | `/team/people/lena` |
| No approvals waiting | Sign in as Jon |
| Your own request | Sign in as Tomas and open `/approvals` |
| Decision not saved | `/approvals?sample=send-error`, then approve |
| Code asked before approving | `/approvals?sample=old-code`, then approve |
| Too few Owners | `/team/people/tomas/remove-access`, then send it |
| Request not sent | `/team/people/jon/remove-access?sample=send-error`, then send it |
| Code asked again | `/team/people/jon/remove-access?sample=old-code`, then send it |
| Warning before sign-out | `/team?sample=idle-warning` |
| Signed out for safety | `/team?sample=signed-out` |
| Wrong password or code | Type anything wrong |
| Too many tries | `/sign-in?sample=paused`, then Continue; or get it wrong 5 times |
| Removed | `/sign-in?sample=removed`, then Continue |
| Join the team | `/join/sample-invite`; works once, until you reset |
| Invite expired | `/join/sample-expired` |
| Lost phone, then a new phone | "Lost your phone?" on the code screen, then a recovery code |
| Page for another role | Sign in as Jon and open `/team` |

For the two sign-in states, fill in any email and password first. Sign out before opening them.

## Code notes

Every time and count limit is in `src/shared/limits.ts`.

The lint rule refuses these imports: one feature from another, the sample backend from anywhere but a feature's `api.ts` (tests may use it to set up data), and features or the sample backend from `shared`.

### Add a feature

1. Make a folder in `src/features/` with its pages, `api.ts`, types and tests. Its `index.tsx` exports the page as default.
2. Add one line to `src/app/features.ts`: menu name, menu section, icon, route, roles and `load`. Add `landingFor` if some roles should start there, and `badge` to show a number beside its menu name.

The menu, the routes and the role check come from that line. The backend must check the role as well.

### Remove a feature

Delete its folder and its line in `src/app/features.ts`. Nothing else refers to it. For example, to remove the Audit log, delete `src/features/audit-log` and the line that starts with `{ name: 'Audit log'`. Entries are still written, because the backend writes them.

`auth` is the exception: the app needs it.

### Connect a real backend

Rewrite each feature's `api.ts` to call it, then delete `src/sample-backend`. The real backend must enforce every rule itself: roles, the second Owner, the audit log, time limits and paused sign-in. The checks in the browser only help people; they protect nothing.
-->
