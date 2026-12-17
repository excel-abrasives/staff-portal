# AGENTS.md — web-portal/

Read the root [`../AGENTS.md`](../AGENTS.md) first, then [`../docs/apps/web-portal.md`](../docs/apps/web-portal.md).

## Rules for this folder

- **You own**: the staff React SPA — login, dashboard, website admin screens, sales console screens, and the public `/pay/<token>` route. Layout/components/theme per `../docs/design-system.md`.
- **You do not own**: the backend API (`../backend/`), the public site (`../public-site/`), the Android app (`../android-app/`), or `../docs/` — report doc changes needed instead.
- **No database access, no secrets, no server code.** All data via `/api/v1` exactly as documented in `../docs/api-contract.md`; do not invent endpoints or rename fields. Need a contract change → state it in the report.
- **Auth**: `POST /api/v1/auth/login` sets the `ea_session` cookie; use `credentials: "include"` on every fetch and `X-Requested-With: fetch` on every mutation. Hydrate `{ user, permissions }` from `GET /auth/me`. Gate UI by `permissions`, never by role name. On 401 → `/login` (except on `/pay/:token`).
- **Server is the guard**: a hidden button is not a control — render a clean forbidden state when the API returns 403.
- **Design**: Tailwind 4 CSS-first `@theme` tokens from `../docs/design-system.md`; status badge colour map; money right-aligned `tabular-nums` via `Intl.NumberFormat("en-IN")`; honest disabled states with reasons; designed empty/loading/error states; confirm destructive actions naming the object.
- **Data**: TanStack Query for server state, typed `api.ts` wrapper that parses the contract error envelope; invalidate related keys after mutations; poll approvals/dispatch/notifications every 30–60 s while visible.
- **No fake data**: every number comes from the API. Never hardcode demo rows into real screens.
- **Ponytail**: build the smallest complete screens; reuse one Button/Badge/DataTable/Drawer; no unrequested UI libraries; no speculative abstractions.
- Use the `impeccable` detector on `src` when installed (`npx impeccable detect src`); otherwise follow `design-system.md` + manual browser checks.

## Verify before reporting

```bash
npm ci --include=dev
npx tsc --noEmit && npm run lint && npm run build
npm run dev   # with backend running on :4000
```

Then exercise the touched screens in a real browser (login, form submit via the visible button, DOM assertions for money/status/disabled reasons, 360/390/768/1280 widths, no console errors). Report: files changed, commands + results, what you exercised, doc changes needed, risks.
