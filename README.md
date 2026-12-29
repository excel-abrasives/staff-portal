# Web Portal — Excel Abrasives

One React SPA for **all staff**: website admin (products, specs, enquiries, pages, redirects, settings, users) **and** sales console (dispatch queue, payment approvals, customers, PIs, ledger, visits, audit log, exports) — plus the public payment page `/pay/<share_token>`.

**Status:** website-admin slice implemented (login/session, permission-gated shell, products list + editor with image upload, variants/specs, categories, industries, enquiries inbox, pages, redirects, users with one-time temp passwords, settings). Sales console screens and `/pay/<share_token>` are still pending.

## Stack

React 19 · Vite · TypeScript · Tailwind 4 · React Router · TanStack Query. No map library (D-60). No server code, no database access, no secrets. Built to static files served by the backend on `sales.excelabrasive.com` (same origin → cookie session, no CORS).

## Read first

1. [`../AGENTS.md`](../AGENTS.md) — master rules
2. [`../docs/apps/web-portal.md`](../docs/apps/web-portal.md) — screens, auth wiring, acceptance, verification
3. [`../docs/api-contract.md`](../docs/api-contract.md) — every endpoint + exact JSON shapes
4. [`../docs/design-system.md`](../docs/design-system.md) — tokens, status colours, UX rules
5. [`../docs/flows.md`](../docs/flows.md) — PI lifecycle, payments, dispatch, visits

## Run (once implemented)

```bash
npm ci --include=dev
npm run dev     # vite on :5173, proxy /api and /media → http://localhost:4000
npm run build   # static dist/ — served by the backend
```

## Ownership

Owns screens only. Data comes from the backend `/api/v1`. Deploy: build output is served by `backend/` (no separate Node app). Never talks to MySQL.
