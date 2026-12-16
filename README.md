# Helpdesk — multi-organisation support

A small helpdesk where each business unit (organisation) keeps its tickets private.
Agents create and work tickets; Admins also delete tickets and see an SLA summary.
Optionally, AI (Google Gemini) suggests a category and priority for new tickets.

**Live:** https://helpdesk-m7wt.onrender.com (sign in with a [test account](#test-accounts))

> Hosted on Render's free plan: after 15 idle minutes the first request can take
> up to a minute while the service wakes up.

## Stack

- **Server:** Node 24, Express 5, TypeScript, MongoDB (Mongoose), Zod
- **Client:** React 19, Vite, Tailwind CSS 4, React Router, TanStack Query, Motion (animations), Lucide icons
- **AI (optional):** Google Gemini Interactions API, `gemini-3.5-flash-lite`
- **Tests:** Vitest + Supertest
- **Monorepo:** pnpm workspaces + Turborepo

## Setup

Needs Node 24+, pnpm, and a MongoDB (local `mongod` or a MongoDB Atlas URI).

```bash
pnpm install
cp server/.env.example server/.env   # then fill in MONGODB_URI and JWT_SECRET
pnpm seed                            # creates the demo organisations and accounts
pnpm dev                             # API on :4000, client on :5173
```

To turn on AI suggestions, set `GEMINI_API_KEY` in `server/.env` (a free key from
Google AI Studio works). Without it the app works the same, and the form says
suggestions are off.

## Tests

```bash
pnpm test
```

What the tests cover (`server/test`):

- **No login is rejected:** every ticket and admin endpoint returns 401 without
  a session, and forged or expired tokens are refused.
- **Cross-organisation access is blocked:** Org B gets 404 reading, updating or
  deleting an Org A ticket, never sees it in lists or searches, and can't create
  a ticket in Org A by sending `orgId`.
- **SLA breach calculation:** unit tests for each priority and the deadline
  edges, plus API tests with backdated tickets checking the breached filter and
  the summary counts.
- Roles (Agent can't delete or see the summary), status rules and history, login.
- **AI suggestion:** the Gemini call is tested with a fake `fetch` (key sent in a
  header, retry on 503, `null` on errors, timeouts and answers outside the allowed
  values), plus the endpoint: login required, input validated, 503 when off.
  No test calls the real Gemini API.

Tests use an in-memory MongoDB (`mongodb-memory-server`), so no database setup is
needed. The first run downloads a MongoDB binary.

## Deploy (Render + MongoDB Atlas)

In production one Node service serves both the API and the built client, so
they share an origin: no CORS, and the session cookie stays first-party.
`render.yaml` describes the service.

1. **Database:** create a free MongoDB Atlas cluster, add a database user,
   and allow network access from `0.0.0.0/0` (Render's free plan has no fixed
   IP). Copy the connection string and add the database name, e.g.
   `mongodb+srv://USER:PASSWORD@cluster0.xxxx.mongodb.net/helpdesk`.
2. **Seed it** from your machine:
   ```bash
   MONGODB_URI="mongodb+srv://..." pnpm seed
   ```
3. **Render:** New → Blueprint → pick this repository. Paste `MONGODB_URI`
   when asked; Render generates `JWT_SECRET`. `GEMINI_API_KEY` is optional and
   turns on AI suggestions.
4. Open the service URL and sign in with a test account below.

Build: `pnpm install --prod=false && pnpm build` · Start: `node server/dist/index.js`
· Health check: `GET /api/health`.

Production mode sends cookies only over HTTPS and sets HSTS, so run it behind
HTTPS (Render does this). On the free plan the service sleeps after 15 idle
minutes, and the first request then takes up to a minute.

## Test accounts

Synthetic accounts created by `pnpm seed`. Password for all: `Helpdesk@2026`

| Organisation   | Role  | Email                   |
| -------------- | ----- | ----------------------- |
| Organisation A | Admin | `admin.a@helpdesk.test` |
| Organisation A | Agent | `agent.a@helpdesk.test` |
| Organisation B | Admin | `admin.b@helpdesk.test` |
| Organisation B | Agent | `agent.b@helpdesk.test` |

## Architecture

```
client/  React SPA (Vite)  ──/api──►  server/  Express API  ──►  MongoDB
```

**Server layout** (`server/src`)

| Path | Purpose |
| --- | --- |
| `app.ts` | Builds the Express app: security headers, CORS, JSON, cookies, routes |
| `middleware/auth.ts` | `requireAuth` (session cookie → user from DB) and `requireRole` |
| `routes/auth.ts` | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| `routes/tickets.ts` | Ticket list, create, view, status change, Admin-only delete |
| `routes/admin.ts` | Admin-only SLA summary |
| `domain/sla.ts` | SLA deadlines and breach rule (pure functions) |
| `domain/status.ts` | Allowed status moves |
| `ai/triage.ts` | Gemini category/priority suggestion, validated against the allowed values |
| `models/` | Mongoose models: Organization, User, Ticket |
| `db/` | Connection and synthetic seed data |

**Client layout** (`client/src`)

| Path | Purpose |
| --- | --- |
| `lib/api.ts` | Typed fetch wrapper for the API; errors carry the HTTP status |
| `lib/auth.tsx` | `useMe`, `RequireAuth` (redirects to login), `RequireAdmin` |
| `pages/LoginPage.tsx` | Sign-in, with one-click demo accounts |
| `pages/TicketsPage.tsx` | List with search, filters (kept in the URL) and live SLA badges |
| `pages/TicketDetailPage.tsx` | Status actions, history, Admin-only delete |
| `pages/NewTicketPage.tsx` | Create a ticket, with the optional AI suggestion |
| `pages/AdminSummaryPage.tsx` | Open / breached / resolved counts, SLA compliance, by priority |
| `components/` | UI kit, badges, toasts, confirm dialog, layout |

The client only hides what a user can't do (for example the Delete button for
Agents). Every rule is enforced by the API.

**How organisations are kept apart**

- The session cookie holds only the user id. On every request the user, with
  their `orgId` and role, is loaded from the database, so the browser can't
  claim a different organisation or role.
- Every `/api` route except health, login and logout runs `requireAuth` first.
- Every ticket query includes the caller's `orgId`. A single-ticket lookup
  matches `{ _id, orgId }`, so another organisation's ticket gives **404**, the
  same as a ticket that doesn't exist.
- Creating a ticket rejects unknown fields, so `orgId` or `status` can't be
  injected. The server sets them.
- The admin summary is computed only over the Admin's own organisation.

**API**

| Method | Path | Who |
| --- | --- | --- |
| `POST` | `/api/auth/login` | public |
| `POST` | `/api/auth/logout` | public |
| `GET` | `/api/auth/me` | signed in |
| `GET` | `/api/tickets?status=&priority=&category=&breached=&q=` | signed in (own org) |
| `POST` | `/api/tickets` | signed in (own org) |
| `POST` | `/api/tickets/suggest` | signed in; AI suggestion, 20/min per user |
| `GET` | `/api/tickets/:id` | signed in (own org) |
| `PATCH` | `/api/tickets/:id/status` | signed in (own org) |
| `DELETE` | `/api/tickets/:id` | Admin (own org) |
| `GET` | `/api/admin/summary` | Admin (own org) |
| `GET` | `/api/health` | public, returns only `{ status: "ok" }` |

**AI suggestion**

- On the new-ticket form, **Suggest** sends the subject and description to the
  server, which asks Gemini for a category, a priority and a one-line reason. The
  agent can **Apply** it (and still change anything) or dismiss it.
- The answer is limited to the app's own categories and priorities by a JSON
  schema, then checked again with Zod; anything else is discarded. The prompt
  tells the model to ignore instructions inside the ticket text.
- The key stays on the server and is sent in a header. Requests are sent with
  `store: false`. One retry on 503/429, a 15-second timeout, and any failure just
  shows "choose manually"; ticket creation never depends on the AI.
- If the agent applied a suggestion, the ticket keeps what the AI said next to
  the final choice, shown on the ticket page.

**Ticket statuses**

| From | Can move to |
| --- | --- |
| Open | In Progress, Resolved, Closed |
| In Progress | Open, Resolved |
| Resolved | In Progress (reopen), Closed |
| Closed | nothing (final) |

Every change is appended to the ticket's status history with who made it and
when. The update only applies if the status hasn't changed since it was read,
so two people can't overwrite each other.

**SLA rule**

Response deadline = created time + Critical 2h / High 8h / Medium 24h / Low 72h.
The first move out of Open counts as the first response. A ticket is
**breached** if it has no response and the deadline has passed, or if the first
response came after the deadline (a late reply doesn't clear the flag).
The summary shows open (Open + In Progress), resolved (Resolved + Closed) and
breached counts, overall and by priority.

## Built for this challenge

**Reused**

- No code, templates or boilerplate generators were used: the repository started
  empty and every file was written for this challenge (see the commit history).
- The stack is the same one I used on an earlier project (Express + MongoDB +
  React/Vite in a pnpm/Turborepo workspace). Only the choice of tools carried over,
  not code.
- Open-source libraries only, as listed in each `package.json`.

**AI tools**

- **Claude Code (Claude Opus 5.5)** was used throughout as a pair programmer. It
  wrote most of the code, tests and docs from my instructions, step by step, with
  one commit per step (marked `Co-Authored-By: Claude` in the history).
- I chose the stack and the scope, reviewed each step, ran the app, and checked
  the behaviour in the browser and against the deployed site.
- The UI redesign (layout, animations with Motion, phone layout) was also written
  with Claude Code from my feedback.
- **Google Gemini** is used inside the app for the optional AI suggestion.
- The demo video was made with Claude Code: a script drove the app in Chrome on
  a local run and captured the screens, and the voiceover is AI-generated
  (Fish Audio). The API and test-run screens show real output, redrawn on screen.
- Design choices it proposed and I accepted: return **404** (not 403) for another
  organisation's ticket so ticket ids can't be probed; load `orgId` and role from
  the database on every request instead of trusting the token; treat the first
  status change out of Open as the first response; keep a ticket breached if the
  response was late; show the admin summary for the Admin's own organisation only.
- To check the cross-organisation tests really catch a leak, the `orgId` filter
  was removed on purpose: 3 tests failed, then it was restored.

**Known limitations**

- "First response" means the first status change out of Open. There are no
  comments or replies on tickets.
- The SLA covers the first response only (no resolution deadline) and uses
  calendar time, not business hours or holidays.
- Subject, description, priority and category can't be edited after creation,
  and tickets have no assignee.
- Users exist only through the seed script: there is no sign-up, user management
  or password reset.
- Sessions are stateless JWT cookies (8 hours). Signing out clears the cookie,
  but a copied token stays valid until it expires.
- The login rate limit is kept in memory, so it resets on restart and isn't
  shared between instances.
- The ticket list returns at most 500 tickets, with no pagination.
- Only the server has automated tests; the client was tested by hand.
- The AI suggestion uses a free Gemini key: it can be slow (several seconds) or
  briefly unavailable when the model is busy, and on the free tier Google may use
  the prompts to improve its models (fine here, as all data is synthetic).
- Running `pnpm seed` again replaces the demo organisations' tickets.
