# Inventory Management System — Frontend

React 18 + TypeScript single-page app for the multi-tenant inventory system.
The API lives in the sibling repo `inventory-backend`.

> **Status: complete (all 7 phases)** — sign-in, forced password change, automatic token refresh, route guards,
> role-based layouts (sidebar on desktop, bottom tabs on phones), profile with password change, and
> the super admin area: platform overview, tenant list (search, status filter, paging), create
> tenant, tenant detail with activate/deactivate and "resend login details".
> Tenant admin area: **Purchases** (products are created and restocked only by recording supplier
> invoices): an All Products tab (stock, prices, stock value at cost and at selling price, expected
> profit, search/sort/paging) and a Purchase History tab (today by default, totals without voided
> purchases, expandable rows); New Purchase with product-name suggestions, new-product fields and
> live totals; import a purchase from Excel (check, then save); purchase page with voiding.
> Product page (small edits, archive, "Buy more", adjust stock, history). **Inventory** page (was "Stock"; `/stock` redirects): opening,
> purchased, sold, adjustments, closing and current stock per product for today, this week, this
> month or custom dates, low-stock filter, sorting, CSV export and adjustments.
> Staff (add, edit, activate/deactivate, reset password by SMS).
> Sales: a till (New sale) for sales persons and the admin, My sales and My summary for sales
> persons, and for the admin a Sales page (filters incl. product, revenue/cost/profit totals) and voiding.
> Admin Dashboard: revenue, profit, transactions and average sale with the change vs the previous
> period, a revenue/profit trend chart, top and lowest sellers, sales per person, payment methods
> and low stock, for today, this week, this month or custom dates; people, products and payment
> methods link to the matching sales. `/status` still shows whether the API is reachable.
>
> **Revision 3:** a new design system (light theme by default with a dark toggle, Inter, indigo,
> Radix-based components, Lucide icons), a collapsible sidebar and top bar with the business logo,
> a distinct console look for the super admin and a phone-first till with bottom navigation.
> **Credit sales** (customer lookup with what they already owe), a **Debtors** page (by customer /
> by sale, status filters, record and reverse payments), **credit purchases** with supplier
> suggestions, a **Payables** page, payment status on Sales and Purchase History, and receivables,
> payables and cash collected on the dashboard. Sales persons see only their own debts and never
> cost or profit.
>
> **Revision 4:** the purchase line's category is a search-as-you-type field that creates a
> category when the name is new ("New category" badge), plus a Categories dialog (rename,
> archive, restore). A **Finance** section for admins: **Expenses**, **Capital & loans** (owner
> capital, drawings, loans and repayments, settling debts from before the app), **Opening
> balances** (one-time setup; opening stock is recorded as an opening-stock purchase),
> **Profit & loss**, **Balance sheet** (as-at date, comparison, balance check, drill-down into
> receivables, payables, inventory and each cash account, asset charts) and **Financial ratios**
> (status, trend, formula tooltips, a plain-language summary, a help drawer and a 12-month
> chart). Statements export to CSV and PDF and print cleanly. Payments and paid-now purchases
> name the account the money went into or came from.

## Stack

Vite · React 18 · TypeScript (strict) · React Router · TanStack Query · Tailwind CSS v4 ·
Recharts · React Hook Form + Zod · axios · Vitest + React Testing Library

## Running locally

Requires Node 22+. Start the backend first (see the backend README), then:

```bash
cp .env.example .env
npm install
npm run dev            # http://localhost:5173
```

The dev server proxies `/api/*` to `VITE_DEV_PROXY_TARGET` (default `http://localhost:8080`),
so the browser always talks to a single origin, just as in production.

## Running with Docker

**Full stack** (Postgres + backend + frontend): use `docker compose up --build` in the
`inventory-backend` repo. It builds this repo from `../inventory-frontend`.

**Frontend only**, against a backend already running on your machine:

```bash
cp .env.example .env
docker compose up --build   # http://localhost:3000
```

In the container, nginx serves the built app and proxies `/api/` to `BACKEND_URL`
(set at container start, no rebuild needed). It also sets security headers (CSP, frame denial,
nosniff, referrer policy), long-term caching for hashed assets, and the SPA fallback.

## Authentication in the browser

- **Access token** is kept in memory only (`lib/auth/tokenStore.ts`), never in `localStorage`.
- **Refresh token** is an `HttpOnly` cookie set by the API; JavaScript cannot read it. On page load
  the app calls `/auth/refresh` to restore the session.
- **Automatic refresh** (`lib/api/http.ts`): when a request gets `401`, the client refreshes the
  session once and retries. Concurrent `401`s share a single refresh, because the server rotates the
  cookie on every refresh and treats a replayed token as theft.
- **Guards** (`features/auth/guards.tsx`): `RequireAuth` → `RequirePasswordChanged` →
  `RequireRole`. The backend enforces the same rules; the guards only keep the UI consistent.
- Role homes: super admin `/admin`, tenant admin `/dashboard`, sales person `/sell`.

The refresh cookie is `Secure`. Chrome, Edge and Firefox accept it on `http://localhost`; if you
develop over plain HTTP in Safari or on a LAN IP, set `AUTH_COOKIE_SECURE=false` in the backend's
`.env` (development only).

## The till (New sale)

- Prices and stock come from the server; the cart shows them and checks quantities (whole numbers for
  counted units, up to 3 decimals for kg/g/l/ml/m, no more than in stock) before sending.
- Each sale gets one random reference (`lib/uuid.ts`, which also works over plain HTTP on the shop
  network). If the connection drops, pressing **Complete sale** again re-sends the same reference,
  so the sale can't be recorded twice; the app says so if it had already been saved.
- If a price changed meanwhile, the server refuses the sale, the cart reloads the new prices and asks
  the cashier to check the total. Stock problems are shown on the line concerned.
- Dates ("Today", "This week") are worked out in the business's time zone, not the device's.
- Receipts print without the navigation (**Print receipt**).

## Performance and resilience

- Pages behind sign-in are loaded on demand (`src/app/router.tsx`): a sales person's phone never
  downloads the admin screens, and the chart library only comes with the dashboard and My Summary.
- If a page fails to render or load, a friendly error page offers **Reload**. After a new deploy,
  an open tab may ask for a page file that no longer exists; that case says "A new version of
  the app is available".
- Toasts confirm every action that saves something, and destructive actions (archive, deactivate,
  void, …) ask for confirmation first.

## Environment variables

| Variable | Used by | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | build | API base path seen by the browser (default `/api`) |
| `VITE_DEV_PROXY_TARGET` | `npm run dev` | Where the dev server forwards `/api` |
| `VITE_APP_NAME` | build | Product name in the sidebar, sign-in page and tab title (default `Inventory`) |
| `BACKEND_URL` | nginx container | Backend address as seen from the container |
| `FRONTEND_PORT` | compose | Host port (default 3000) |

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check and build to `dist/` |
| `npm run typecheck` | Type-check only |
| `npm test` | Run tests once (Vitest + jsdom) |
| `npm run test:watch` | Tests in watch mode |

## PDF exports

Statements are exported as real PDF files in the browser with jsPDF and jspdf-autotable
(`features/accounting/pdf.ts`), loaded only when someone exports. The header carries the business
name, the period or "as at" date and the currency. Print also works (`window.print()` with print
styles).

## Design system

Tokens (colours, radii, shadows, light and dark) are CSS variables in `src/index.css`, mapped into
Tailwind v4 with `@theme inline`; components use the token classes (`bg-card`, `text-muted-foreground`,
`bg-primary`, …), never raw palette colours, so dark mode and a rebrand are one file. The theme
(`light`, `dark` or `system`) is kept in `localStorage` (`inventory.theme`) and applied before the
first paint. Text and controls meet WCAG AA contrast in both themes; motion respects
`prefers-reduced-motion`; receipts print cleanly.

Components in `src/components/ui`: Button, Card, Badge, StatusBadge, Alert, form fields, Modal and
ConfirmDialog (Radix Dialog), DropdownMenu and RowActions, Tabs and SegmentedControl, DataTable
(sticky header, sorting, row actions, pagination, empty state, cards on phones), DateRangePicker,
StatCard (with trend), MoneyText, Skeletons, ThemeToggle.

**Style guide:** run `npm run dev` and open `/design` to see every component in both themes. The
route only exists in development builds.

## Project layout

```
src/
├── app/           App shell, routes, navigation per role, layouts
├── components/ui  Design-system components (see above)
├── features/
│   ├── auth/      login, forced password change, AuthProvider, guards
│   ├── account/   profile and change password (every role)
│   ├── admin/     super admin: overview, tenants list/create/detail
│   ├── purchases/ Purchases page (All Products, Purchase History), New Purchase, Excel import, voiding
│   ├── accounting/ Expenses, Capital & loans, Opening balances, P&L, Balance sheet, Ratios, PDF export
│   ├── products/  product page and edit, Categories dialog
│   ├── inventory/ Inventory page (report, CSV) and adjustments
│   ├── credit/    shared payment dialogs and payment history
│   ├── debtors/   Debtors page (admin and sales persons)
│   ├── payables/  Payables page (admin)
│   ├── business/  business logo
│   ├── design/    dev-only style guide (/design)
│   ├── reports/   admin dashboard and its trend chart
│   ├── sales/     till (New sale), receipts, My sales, My summary, admin Sales list, voiding
│   ├── staff/     sales persons
│   └── system/    API status page
├── lib/
│   ├── api/http.ts   axios client, ApiError, single-flight token refresh
│   ├── auth/         token store, session events, roles
│   ├── dates.ts      date ranges in the business's time zone
│   ├── uuid.ts       sale references that also work over plain HTTP
│   └── queryClient.ts
└── test/          Test setup and render helpers
```
