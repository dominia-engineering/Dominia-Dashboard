# Dominia staff dashboard

The website for Dominia staff. It has Sign in, Team, Approvals and Audit log (Phase 1), and App config (Phase 2: settings are view only, and you can ask for a new name of a territory).

It holds no data, passwords or keys of its own. Everything comes from the backend (`src/modules/admin` in `dominia-backend`), which also enforces every rule.

## Run it on your computer

You need Node 20.19 or newer, Docker, and the backend repository.

1. In the backend: `npm install`, then `npm run admin:local -- --reset`. This runs only the dashboard's part, with a local test database and made-up logins and emails. It prints two logins. **Do not use `npm run dev` there: it uses the live database.**
2. Here: `npm install`, then `npm run dev`.
3. Open http://localhost:5180 and sign in. Scan the QR code with an authenticator app on your phone.

To try real staff logins, with the Supabase project for testing, start the backend with `npm run admin:real-login` instead. Set it up first: see "Sign in with the real test project" in the backend's `docs/ADMIN_API.md`.

Invite and reset emails are written to `.admin-local/outbox.txt` in the backend. To act as two people at once, use a second browser or a private window: tabs share one sign-in.

| Command | What it does |
|---|---|
| `npm run typecheck` | Checks the types |
| `npm run lint` | Checks the code, including which part may import which |
| `npm test` | Runs all tests. They need no backend |
| `npm run build` | Builds the live version into `dist/`, then checks that it holds no sample data, sample logins or keys |
| `npm run preview` | Shows the built version at the same address |

## Put it online

All steps, also those for the backend, are in the backend's `docs/ADMIN_GO_LIVE.md`, for Railway and with rules for any other host. Railway serves this website as `Caddyfile` says. For this website:

- **Use two addresses of one domain,** such as `dashboard.example.com` for this website and `api.example.com` for the backend. The sign-in cookie works only then. Build with `VITE_ADMIN_API_URL=https://api.example.com`.
- Do not let this website's host pass `/admin` on to the backend. The backend could then take that host for the caller, so all staff would share one sign-in limit, and a stranger could use it up.
- The backend setting `ADMIN_DASHBOARD_URL` must be the exact address of this website.
- The host must answer every other address with `index.html`, so that links such as `/join` open. The secret of an emailed link comes after a `#`, so the host never receives it.
- The host must use HTTPS and send these headers with every answer:

  | Header | Why |
  |---|---|
  | `Content-Security-Policy: frame-ancestors 'none'` | No other site can show the dashboard inside its own page |
  | `X-Content-Type-Options: nosniff` | The browser does not guess what kind of file it gets |
  | `Referrer-Policy: no-referrer` | Other sites are not told which page someone came from |
  | `Strict-Transport-Security: max-age=31536000` | The browser never uses an address without HTTPS |

- Publish only the `dist/` folder of a build that passed its check.

Never add a Supabase key here. What the backend needs is in its `docs/ADMIN_GO_LIVE.md`.

## How it is organised

```
src/
  app/              startup, routes, menu, feature list
  features/         one folder per feature: auth, team, approvals, audit-log, app-config
  shared/           calls to the backend, buttons, tables, forms, styles, roles, time limits
  sample-backend/   a stand-in for the backend, for tests only
eslint/             the rule that keeps these parts separate
scripts/            the check of the built files
```

## Add or remove a feature

- **Add:** make a folder in `src/features/`, then add one line to `src/app/features.ts`.
- **Remove:** delete its folder and its line in `src/app/features.ts`.

`auth` cannot be removed. Features may not import from each other; `npm run lint` checks this.

<!--
More detail for developers. GitHub hides this part; open the file to read it.

## Calls to the backend

- Each feature has one `api.ts` with all its calls. They go through `src/shared/api-client.ts`, which adds the cookie, reads error answers and tells open pages to load again.
- Pages load again after a change, when someone comes back to the tab, and every 30 seconds. Reading never extends the 30 minutes without activity; `keep-active` does, at most every 30 seconds while someone uses the page.
- `no-answer` is the only error made here: the answer never came, so a change may or may not have been saved. The message says so.
- `npm run dev` and `npm run preview` pass `/admin` on to http://127.0.0.1:3100. Set `ADMIN_BACKEND` for another address. The port is 5180 because the backend accepts calls from that address only.

## Tests

`src/test-setup.ts` lets `src/sample-backend/` answer `fetch`, so tests run the real screens and the real `api.ts` files against the same addresses, bodies and errors as the backend. Lint refuses an import of it anywhere else, and the build check looks for its contents. When the backend's answers change, change `src/sample-backend/http.ts` too.

In tests, `?sample=loading`, `error`, `empty`, `send-error` and `email-fails` in the address make those states.

## Try the harder states

With `npm run admin:local` running in the backend:

| State | How |
|---|---|
| The email was not sent | Create `.admin-local/email-fails`, approve an invite, delete the file, then Send again |
| Lost phone | "Lost your phone?" on the code screen, then a recovery code |
| Code asked again | Wait 10 minutes, then send a request |
| Too few Owners | Ask to remove one of the two Owners |
| Paused | Get the password wrong 5 times |
| Did not load | Stop the backend |

## App config

- For Owners and Operations. Settings are view only: the backend has no route to ask for another value yet.
- **The game does not use saved values yet.** The page and the requests in Approvals say so. Change those texts when they are connected. Names of territories are different: a new one is live as soon as it is approved.
- **Territory names** (`/app-config/territories`): search from 2 characters, 50 results at most, then ask for a new name with a reason. No setting may get the key `territories`, because `/app-config/<key>` is the page of a setting. Every key has a dot in it, so none does.
- `npm run admin:local` starts without territories. Add made-up ones to its test database to try this page.
- To see the `FLAG_OVERRIDES` warning, start the backend with it, for example `FLAG_OVERRIDES='{"streaks":false}' npm run admin:local` in Git Bash. The warning also appears when its content cannot be read.

## Rules worth knowing

- Approvals also has requests about settings (`App config`) and `Territory names`. Owners and Operations can ask and withdraw their own. Only another Owner approves or declines, so Operations has no buttons for that and no number in the menu. Operations never sees Team requests.
- Approving a new name of a territory changes only the name, at once. A name that changed after the request was made is not overwritten: decline the request. The territory's owner gets no message.
- One new name can wait for each territory. One person can have 20 requests about settings and names waiting, and can ask 30 times a minute.
- A name has 1 to 100 characters, counted as JavaScript does after trimming, so an emoji can count as two or more. The page checks the length; the backend also refuses a name that nobody can see, or one of more than one line.
- Nobody approves their own request. You can withdraw it.
- An Owner cannot approve or decline their own removal or role change, nor the undo of one. Another Owner decides. They can withdraw it if they asked for it. They also cannot approve a request that would cancel a waiting removal or role change about them.
- At least two active Owners must remain. A removal or role change that breaks this is refused when it is sent, and again when it is approved.
- A removal can be sent while another request about the same person waits. If the removal is approved, the other request is cancelled.
- Fewer than two Owners who can sign in after a reset: the page warns before asking and before approving, but allows it. If nobody can approve any more, the technical team runs `scripts/give-owner-link.mts` in the backend.
- A code works once. Codes at sign-in and codes while signed in have separate counts of 5 tries for each person.
- 5 wrong passwords for one email from one internet address pause that email there for 15 minutes; 50 from all addresses together pause it everywhere.
- When an Owner is removed or gets another role, their waiting requests are cancelled.
- A reset clears the password, the authenticator app and the recovery codes. The person gets a 24-hour link to set them up again.
- After signing in with a recovery code, the person must link a new phone first. Their other sessions end at once.
- Undo is offered for an approved role change, setting or name that is still in effect. It is a new request and needs approval.

The times and counts in `src/shared/limits.ts` are for texts and warnings. The backend has its own and decides.

### Add a feature

1. Make a folder in `src/features/` with its pages, `api.ts`, types and tests. Its `index.tsx` exports the page as default.
2. Add one line to `src/app/features.ts`: menu name, menu section, icon, route, roles and `load`. Add `landingFor` if some roles should start there, and `badge` to show a number beside its menu name.

The menu, the routes and the role check come from that line. The backend must check the role as well.
-->
