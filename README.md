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

```bash
pnpm install
cp server/.env.example server/.env   # then fill in values
pnpm dev                             # API on :4000, client on :5173
```

## Tests

```bash
pnpm test
```

## Test accounts

_To be added with the seed script._

## Architecture

_To be added._

## Built for this challenge

- **Reused:** nothing copied from earlier projects. The stack (Express + MongoDB +
  React/Vite) matches what I used previously; all code here was written fresh.
- **AI tools:** _to be filled in._
- **Known limitations:** _to be filled in._
