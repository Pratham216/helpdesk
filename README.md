# Helpdesk — multi-organisation support

A small helpdesk where each business unit (organisation) keeps its tickets private.
Agents create and work tickets; Admins also delete tickets and see an SLA summary.

> Status: work in progress.

## Stack

- **Server:** Node 24, Express 5, TypeScript, MongoDB (Mongoose), Zod
- **Client:** React 19, Vite, Tailwind CSS 4, React Router, TanStack Query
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

## Tests

```bash
pnpm test
```

Tests use an in-memory MongoDB (`mongodb-memory-server`), so no database setup is
needed. The first run downloads a MongoDB binary.

## Test accounts

Synthetic accounts created by `pnpm seed`. Password for all: `Helpdesk@2026`

| Organisation   | Role  | Email                   |
| -------------- | ----- | ----------------------- |
| Organisation A | Admin | `admin.a@helpdesk.test` |
| Organisation A | Agent | `agent.a@helpdesk.test` |
| Organisation B | Admin | `admin.b@helpdesk.test` |
| Organisation B | Agent | `agent.b@helpdesk.test` |

## Architecture

_To be added._

## Built for this challenge

- **Reused:** nothing copied from earlier projects. The stack (Express + MongoDB +
  React/Vite) matches what I used previously; all code here was written fresh.
- **AI tools:** _to be filled in._
- **Known limitations:** _to be filled in._
