# State of the system — 22 November 2026 (updated after the audit loops)

What is left across both repositories, by category, with an honest note on how much
of each was verified. Update it after any phase that adds or finishes work.

**Scope.** A targeted survey: the routes and `lib/` of the storefront were read,
both test suites and the type checker and linter were run, and the backend routes
were listed. It is **not** a security review of the whole system, and nothing here
was load-tested.

**Size and health.** Backend: 287 tests passing, `npm audit` 0 (contracts 19, platform 66, partner
13, catalogue 17, gateway 48, inventory 12, identity 112). Web: 45 passing
(auth helpers only); `tsc` and `eslint` clean. 4 migrations (one per service,
plus the identity init). Both repos on `main`.

---

## The one-line answer

**The storefront is complete to look at and sign in to; it cannot take an order.**
Between "browse and sign in" and "buy" sit three missing backend pieces: the
catalogue cut-over, an order service, and a payment provider. Everything else
below is smaller.

---

## 1. Blocks launch: a buyer cannot buy

| # | Item | State | Blocked on |
|---|---|---|---|
| 1 | **Storefront reads fixtures, not the catalogue service** (BUG-003). `lib/catalog.ts` is the single seam; the service already serves plants, categories and collections | Not started | Engineering. Variants, per-city prices and seeds/accessories are not all served by the service yet, so it needs extending first |
| 2 | **No order service.** Checkout shows the quote and a disabled button. Needs orders, lines, status, and a stock reservation through the inventory service | Not started | Engineering, plus decision 4 |
| 3 | **No payment.** No provider integrated, no webhook, no refund path | Not started | **Owner:** which provider (Razorpay and Cashfree are the usual Indian choices) and whether cash on delivery launches first. Needs a business account with KYC |
| 4 | **Seller disclosure.** Buyers never see the nursery. Invoices and Indian e-commerce rules generally require the supplier named | Open question | **Owner with an accountant or lawyer** |
| 5 | **Addresses.** Account shows "No saved addresses"; checkout has no address capture | Not started | Engineering (identity or the order service) |
| 6 | **Saved plants.** The heart on a plant is not persisted | Not started | Engineering |
| 7 | **Order history and tracking.** No page, no data | Not started | Depends on 2 |

## 2. Blocks going live: not deployable yet

| Item | State |
|---|---|
| Dockerfiles for the five services; production compose | Missing. See `DEPLOYMENT.md` §6 |
| CI (typecheck, lint, test, build, deploy) | Missing |
| Production secrets, JWT keys on the server, MSG91 DLT approval | Owner action; lead time of days |
| Backups and a tested restore | Missing |
| Error tracking and uptime alerts | Missing |
| Domain and DNS | Owner |

## 3. Admin and nursery dashboards

Both render fixtures and **none of their write controls persist**. Gating is real
(ADMIN role, nursery membership) but the data behind them is not.

- Admin: catalogue create/edit, nursery verification, subscription billing, the
  overview numbers. The catalogue service has read routes only; admin writes need
  endpoints (the internal routes in partner and inventory exist for sellability and
  stock, but not catalogue CRUD).
- Nursery dashboard: stock editing should call `PUT /internal/stock/...` in
  inventory. The enquiry inbox exists although buyers can no longer message a
  nursery (white-label): decide whether it stays.
- `/partner` application form submits nowhere.

## 4. Done this session (22 Nov 2026)

- Shared documentation system (this folder): `SESSION-LOG.md`, `HANDOVER.md`,
  `context.md`, `Bugs.md`, `ACTIONS.md`, `tools/continue-forward.js`, root `CLAUDE.md`.
- Help and policy pages (FAQ, shipping, returns, privacy, terms, contact), route
  error boundary, loading skeleton, sitemap, robots, manifest, icon. Footer no
  longer links the admin console. **Policy wording is a draft: the owner and a
  lawyer must review it before launch.**

## 4b. Audit loops done and still open (22 Nov 2026)

Full detail in `docs/AUDIT-2026-11-22.md`.

**Done:** Next.js critical advisory fixed (16.4.6); security headers, CSP in report-only; platform-wide SMS cost ceiling; dead and oversized assets removed, Draco self-hosted; Prisma-chain advisory cleared; CI and Dependabot written (**unrun**).

**Still open:** Dockerfiles and a production compose (next); switch the CSP to enforcing after a clean real-deploy pass; BUG-022 (hydration warning), BUG-023 (all pages dynamic), BUG-024 (gateway should be private); the profile-hint cookie to drop the per-page `/me` call; in-memory rate limits if the gateway is ever scaled out; Msg91 adapter still unverified against a real account.

## 5. Smaller gaps

| Item | Note |
|---|---|
| **Translations.** `hi`, `mr`, `pa` dictionaries cover nav, auth and actions; most page copy is English-only | Not counted by a scanner yet |
| **Web tests** (BUG-006). Nothing covers `quote()`, `priceIn`, the cart store or `searchCities` | Pure functions, cheap to cover |
| **No end-to-end test** of sign-in plus basket plus checkout | Playwright, once checkout exists |
| **Accessibility.** No screen-reader or keyboard walkthrough of dashboard and admin | |
| **Footer line** "Demo frontend, catalogue data is illustrative" is still shown | Remove at the catalogue cut-over |
| **Product photos** come from Unsplash; the Draco decoder loads from Google's CDN | Replace before launch / self-host |
| **Rate-limit behind a proxy.** `TRUST_PROXY` must match the real proxy | Verify on deploy |
| **Customer category dropdown** still lists collection links | Owner decision (only the nav item was removed) |

## 6. Suggested order

1. Owner decisions: payment provider and COD, seller disclosure. These gate the rest.
2. Extend the catalogue service to serve variants, prices and products; cut
   `lib/catalog.ts` over (closes BUG-003, removes the footer demo line).
3. Order service (orders, addresses), checkout wired to it, order history.
4. Payment integration.
5. Admin and dashboard writes.
6. Dockerfiles, CI, backups, monitoring; deploy to staging; launch checklist in
   `DEPLOYMENT.md`.
7. Web tests and translations alongside, not at the end.
