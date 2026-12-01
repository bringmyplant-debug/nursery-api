# Bug log — Bring My Plants

> **This file lives in `nursery-api` and is maintained here.** It covers both
> repositories (several defects span the boundary), and `nursery-api` is the hub
> both repos talk to. It moved here from `nursery-web` on 22 November 2026.

Every defect found, whether it reached a build or was caught during development.

**Last updated:** 22 November 2026 (security and performance audit, `docs/AUDIT-2026-11-22.md`)

| | Count |
|---|---|
| **Open** | 5 |
| **Closed** | 21 |
| **Accepted / won't fix** | 2 |
| **Total logged** | 28 |

<!--
Recount with (run at the repo root):
  open:     sed -n '/^## Open/,/^## Closed/p'   Bugs.md | grep -cE '^### BUG-'
  closed:   sed -n '/^## Closed/,/^## Accepted/p' Bugs.md | grep -cE '^### BUG-'
  accepted: sed -n '/^## Accepted/,/^## Not yet reviewed/p' Bugs.md | grep -cE '^### BUG-'
Do not type counts from memory. Move entries between sections; do not change
how the count is taken.
-->

## How to use this log

1. Record every finding in the format below: id, severity, app; symptom; cause;
   fix; **how found**; **how verified** (the command and its result, or "not
   verified"); files; class; status.
2. Status words that mean something: FIXED (and where — working tree,
   committed, deployed), MITIGATED (a follow-up is open and named), OPEN,
   ACCEPTED (with the reason), "not verified".
3. Keep unresolved items in Open and move fixed ones down to Closed.
4. "How found" matters more than it looks. The cheap techniques that worked
   here: reading computed styles in the browser rather than trusting the
   stylesheet, stashing the diff and re-running to separate pre-existing noise
   from new noise, and asserting both ends of a rename.
5. Areas not reviewed go in "Not yet reviewed", not in the counts. An
   unreviewed area is not a clean one.

## Bug classes index

Classes seen so far: cross-app schema drift, layout overflow, image processing,
render-phase and hydration, CSS cascade, wrong input used, incomplete rename,
missing test coverage, concurrency and idempotency, config and deploy,
infrastructure and resilience, tooling, unwired features, environment noise.
Next id: **BUG-027** (accepted entries use BUG-A03 next).

---

## Open

### BUG-022 — Home page hydration mismatch on the scroll-reveal blocks · LOW · web
**Symptom:** the dev console logs "A tree hydrated but some attributes of the server rendered HTML didn't match": `data-rv` elements are server-rendered with class `rv-in` and the client renders them without it.
**Cause:** not established. The reveal runtime (`MotionRuntime`) adds `rv-in` to elements already in view; something marks them before hydration finishes. Not shown to affect behaviour.
**Found by:** reading the dev-server log while testing the Next 16.4.6 upgrade.
**Verified:** seen once; **not established whether it predates the upgrade**, and not bisected.
**Files:** `nursery-web/apps/web/src/components/motion/MotionRuntime.tsx`, `Reveal.tsx`
**Class:** React render-phase / hydration · **Status:** OPEN

### BUG-023 — Every storefront page is server-rendered per request · MEDIUM · web
**Symptom:** `next build` lists nearly every route as dynamic, including static pages such as `/privacy` and `/terms`. Nothing is cached at a CDN, so every view costs a server render.
**Cause:** the store layout reads the session, city and locale cookies, which opts the whole tree out of static rendering.
**Fix:** move city-dependent prices and the account badge into client islands (or a cache-key strategy) so content pages can be static or ISR. Large refactor; blocked by the catalogue cut-over (BUG-003).
**Found by:** the performance audit (P2) and the `next build` route table.
**Verified:** route table from `next build` on 22 Nov 2026.
**Files:** `nursery-web/apps/web/src/app/(store)/layout.tsx`, `lib/auth/session.ts`, `lib/city.server.ts`, `lib/i18n/server.ts`
**Class:** Performance and wasted work · **Status:** OPEN

### BUG-024 — The gateway's public surface is larger than needed · MEDIUM · gateway
**Symptom:** `/docs/openapi.json` and an aggregated `/health` are served unauthenticated, rate limits live in process memory (N instances means N times the limit), and `/v1/auth` is reachable directly.
**Cause:** the gateway was designed as the public entry; in this architecture only the Next.js server calls it.
**Fix:** deploy it on a private network (done in `docs/DEPLOYMENT.md` as guidance, not yet in any deploy). If a public mobile client appears later: disable `/docs` in production, move the rate-limit store to Redis.
**Found by:** the security audit (S5, S6).
**Verified:** read from `gateway/src/app.ts`; not exploited.
**Files:** `nursery-api/gateway/src/app.ts`
**Class:** Infrastructure, resilience and cost · **Status:** MITIGATED (deployment guidance only; nothing deployed yet)

### BUG-003 — Web and API catalogue data drift silently · HIGH · both
**Symptom:** `nursery-web/apps/web/src/lib/data/plants.ts` and
`nursery-api/seed-data/plants.json` are two sources of truth for the same
plants (and the variants and collections beside them). Editing one does not
touch the other, and nothing fails when they disagree.
**Cause:** the services were seeded from the web fixtures and the storefront was
never pointed at the catalogue service. `lib/catalog.ts` still reads fixtures.
**Fix:** cut `lib/catalog.ts` over to the gateway (`/v1/plants`, `/v1/categories`,
`/v1/collections`), which deletes the problem. Until then, `npm run verify:parity`
in `nursery-api` compares the two and should be run after any fixture edit.
**Found by:** adding `Plant.season` and having to touch five files by hand.
**Verified:** not verified in CI; the parity script exists but is manual.
**Files:** `nursery-web/apps/web/src/lib/data/plants.ts`, `nursery-api/seed-data/plants.json`, `nursery-api/scripts/verify-parity.js`
**Class:** Cross-app schema drift · **Status:** OPEN

### BUG-006 — Test coverage is thin on the storefront · MEDIUM · web
**Symptom:** the backend has 280 passing tests (contracts 19, platform 66,
partner 13, catalogue 17, gateway 48, inventory 12, identity 105) and the web app
has 45 (the redirect sanitiser and phone handling only). Nothing covers
`quote()`, `priceIn`, `searchCities` ranking, the care-scale projections in
`care.tsx`, `formatINR` rounding, or the cart store.
**Cause:** never set up for the storefront; the auth work added the first runner.
**Fix:** start with the pure functions that are already load-bearing: `quote()`,
`priceIn`, `formatINR`, `searchCities`, care projections. Then the cart store.
**Verified:** counts from `npm test` (api) and `npx vitest run` (web) on 22 Nov 2026.
**Class:** Missing test coverage · **Status:** OPEN (partly addressed)

## Closed

### BUG-025 — `prisma migrate deploy` failed in production: empty shadow database URL · HIGH · all services
**Symptom:** the first production migration run stopped with "`datasource.shadowDatabaseUrl` in `prisma.config.ts` must not be an empty string."
**Cause:** every service's `prisma.config.ts` set `shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL ?? ""`; production has no shadow database.
**Fix:** the key is only set when the variable is.
**Found by:** running the production compose `migrate` job in Docker. Local dev never hit it because dev sets the variable.
**Verified:** migrations then applied to empty probe databases for all four services (partner with PostGIS), and report "No pending migrations" on a second run.
**Files:** `nursery-api/services/*/prisma.config.ts`
**Class:** Config, env and deploy · **Status:** FIXED (working tree)

### BUG-026 — The web app could not type-check on its own · MEDIUM · web
**Symptom:** `next build` in an isolated install (the Docker image) failed with "Cannot find name 'describe'" in the two test files.
**Cause:** the tests used vitest globals but the web workspace declares no test types; they resolved locally only because the retired `apps/api` monolith installs `@types/jest` into the shared `node_modules`.
**Fix:** the tests import `describe`, `it`, `expect` from `vitest` explicitly.
**Found by:** building the web Docker image.
**Verified:** `tsc`, 45 tests, then the image build succeeded.
**Files:** `nursery-web/apps/web/src/lib/auth/{phone,safe-redirect}.test.ts`
**Class:** Build, tooling and process · **Status:** FIXED (working tree)

### BUG-017 — Next.js 16.3.8 shipped with a critical advisory set · CRITICAL · web
**Symptom:** `npm audit --omit=dev` reported 1 critical: unauthenticated remote code execution through image optimisation (SVG) and `use cache`, a Server Actions denial of service, and cache and cookie disclosure issues.
**Cause:** dependency pinned at 16.3.8; no audit gate or update bot existed.
**Fix:** `next` and `eslint-config-next` pinned at 16.4.6. CI audit gate and Dependabot added (BUG-021).
**Found by:** `npm audit` during the audit.
**Verified:** audit shows no critical or high for the storefront; `tsc`, `eslint`, 45 tests, `next build`; live `verify:auth` 42/42; a real browser sign-in on 16.4.6 reaching the account page.
**Files:** `nursery-web/apps/web/package.json`, `package-lock.json`
**Class:** Config, env and deploy · **Status:** FIXED (working tree)

### BUG-018 — The storefront sent no security headers · HIGH · web
**Symptom:** no CSP, HSTS, frame-ancestors, nosniff, referrer or permissions policy; `X-Powered-By` advertised the framework.
**Cause:** `next.config.ts` set none.
**Fix:** the headers added; CSP in **report-only** because the 3D hero, remote images and Next's inline scripts make an untested enforcing policy an outage risk; HSTS in production only.
**Found by:** the security audit (S2).
**Verified:** `curl -I` shows the headers; hero, plant list and sign-in loaded with no CSP violation in the console. **Not enforcing yet**: switch `Content-Security-Policy-Report-Only` to `Content-Security-Policy` after one clean pass on a real deploy.
**Files:** `nursery-web/apps/web/next.config.ts`
**Class:** Injection, escaping and content security · **Status:** FIXED (working tree), enforcement pending

### BUG-019 — Nothing capped what sign-in SMS could cost · HIGH · identity
**Symptom:** OTP requests were limited per number (5/hour) and per IP (20/min, roughly 28,800 a day), but rotating numbers and addresses made the bill unbounded.
**Cause:** no platform-wide ceiling.
**Fix:** `OTP_MAX_PER_HOUR_GLOBAL` (1000) and `OTP_MAX_PER_DAY_GLOBAL` (5000); `smsBudgetWaitSeconds` enforced in `OtpService.issue()`; logs `SMS budget reached`.
**Found by:** the security and cost audit (S3).
**Verified:** 6 unit tests, a Postgres-backed test (different numbers, refused before any SMS is sent, recovers after the window), identity 112 passing, rebuilt service, `verify:auth` 42/42. **Trade-off:** hitting the ceiling also blocks genuine sign-ins; defaults are guesses, not measured traffic.
**Files:** `nursery-api/services/identity/src/otp/{otp.logic,otp.service}.ts`, `config/{env,settings}.ts`, `.env.example`
**Class:** Rate limits, abuse and cost of abuse · **Status:** FIXED (working tree)

### BUG-020 — Dead and oversized assets, and a third-party script origin · LOW · web
**Symptom:** a stray 2.3 MB duplicate of the team photos in `src/app/public/`; a 2.3 MB PNG as the About-page source; the Draco decoder loaded from `gstatic.com`.
**Fix:** stray folder removed; photo is now an 800 px JPEG (67 KB); decoder self-hosted at `public/draco` (copied from the installed `three` 0.186.1) and the CDN dropped from the CSP.
**Found by:** the performance audit (P3, S9).
**Verified:** hero loads `/draco/*` and the GLB with no console errors. The About page image was **not** viewed after the change.
**Files:** `nursery-web/apps/web/public/{draco,images}`, `src/components/hero/plant/GlbPlant.tsx`, `src/app/(store)/about/page.tsx`
**Class:** Performance and wasted work · **Status:** FIXED (working tree)

### BUG-021 — No dependency gate, and a high advisory in the Prisma chain · MEDIUM · both
**Symptom:** `effect` <= 3.22.0 (ReDoS, pulled in by the Prisma CLI) flagged high; nothing would have caught BUG-017.
**Fix:** `overrides: { effect: "3.22.5" }` in `nursery-api` (audit now 0); `.github/workflows/ci.yml` (typecheck, lint, test, build, `npm audit --audit-level=high`, weekly) and Dependabot in both repos.
**Verified:** audit 0; migrations still apply; all backend suites, typecheck and lint pass. **The workflows have not run on GitHub.**
**Files:** `nursery-api/package.json`, `.github/` in both repos
**Class:** Build, tooling and process · **Status:** FIXED (working tree), CI unrun

### BUG-004 — Rebrand left the old name in prose · MEDIUM · web
**Symptom:** "Nursery Co." appeared in body copy on `/about` and in the WhatsApp
message template on `/nurseries/[slug]`.
**Cause:** the rename went through `lib/brand.ts`, which covers the wordmark,
metadata and footer, but hard-coded prose does not read from `BRAND.name`.
**Fix:** the About page was rewritten in the white-label pass (Nov 2026); the
WhatsApp template now interpolates `BRAND.name`.
**Found by:** `grep -rni "nursery co" apps/web/src` after the rename.
**Verified:** the same grep over `apps/web/src`, `nursery-api` and docs now matches only dated history in `context.md`.
**Files:** `apps/web/src/app/(store)/about/page.tsx`, `apps/web/src/app/(store)/nurseries/[slug]/page.tsx`
**Class:** Incomplete rename · **Status:** FIXED (working tree)

### BUG-005 — The `season` migration had never been run · MEDIUM · api
**Symptom:** the monolith's seed would fail against a database without the
hand-written `season` migration.
**Cause:** migration written without a database to run it against.
**Fix:** superseded. The monolith (`nursery-web/apps/api`) is no longer extended;
the catalogue service's initial migration includes `season` and was applied and
seeded during the live verification runs.
**Verified:** `catalogue` schema has `season Season @default(ALL_SEASON)`; `npm run db:migrate && npm run db:seed` ran against the live stack in earlier sessions. Not re-run on 22 Nov.
**Files:** `nursery-api/services/catalogue/prisma/schema.prisma`
**Class:** Cross-app schema drift · **Status:** CLOSED (superseded)

### BUG-011 — Concurrent OTP requests could bypass the per-phone limit · HIGH · identity
**Symptom:** two simultaneous `otp/request` calls for one number could both pass
the "5 per hour" and "30 s resend" checks, and both create live codes.
**Cause:** the checks, the supersede of older codes and the insert ran as separate
statements with no lock between the read and the write.
**Fix:** `OtpService.issue()` runs checks, supersede and create in one transaction
under `pg_advisory_xact_lock(hashtextextended('otp:'||phone, 0))`.
**Found by:** the security review of the sign-in work.
**Verified:** identity suite, 105 passing, after the change.
**Files:** `nursery-api/services/identity/src/otp/otp.service.ts`
**Class:** Concurrency, ordering and idempotency · **Status:** FIXED (working tree, committed)

### BUG-012 — The gateway answered 500 when an upstream was down · MEDIUM · gateway
**Symptom:** with the identity or catalogue service stopped, the gateway returned
a generic 500, which the web app could not tell from a bug.
**Cause:** proxy failures were not mapped to a status.
**Fix:** mapped through `statusFor` (`gateway/src/upstream-errors.ts`): 502 for an unreachable upstream, 504 for a timeout.
**Found by:** stopping services during live verification.
**Verified:** gateway suite (48 passing) and by stopping a service by hand.
**Files:** `nursery-api/gateway/src/upstream-errors.ts`
**Class:** Infrastructure, resilience and cost · **Status:** FIXED (committed)

### BUG-013 — Production safety check failed open for an unknown NODE_ENV · MEDIUM · identity
**Symptom:** a typo such as `NODE_ENV=prod` skipped the "refuse dev secrets" checks.
**Cause:** `assertProductionSafe` ran only when the value was exactly `production`.
**Fix:** fail closed: the checks run unless NODE_ENV is `development` or `test`.
**Found by:** the security review.
**Verified:** identity suite, 105 passing.
**Files:** `nursery-api/services/identity/src/config/env.ts`
**Class:** Config, env and deploy · **Status:** FIXED (committed)

### BUG-014 — Echeveria and Agave hero models rendered with black pots · MEDIUM · web
**Symptom:** two of the six hero plants showed solid black pots and dark leaves.
**Cause:** the compressed GLB's base-colour texture was the subsurface (SSS) map,
not the albedo (COL) map. A metalness hypothesis was tried first and disproved.
**Fix:** re-exported from the COL texture and recompressed (draco + webp, 1024 px).
**Found by:** looking at each model in the browser pane, not in the file.
**Verified:** all six models loaded and viewed via `?plant=<id>`.
**Files:** `nursery-web/apps/web/public/models/*.glb`
**Class:** Wrong input used · **Status:** FIXED (committed)

### BUG-015 — The dev OTP lookup could not be run from PowerShell · LOW · tooling
**Symptom:** `curl -H "x-internal-token: ..." localhost:4104/internal/dev/otp/<phone>`
fails with an Invoke-WebRequest "Headers" binding error.
**Cause:** in Windows PowerShell `curl` is an alias for Invoke-WebRequest.
**Fix:** `npm run otp -- <phone>` (`scripts/dev-otp.js`) works in any shell.
**Verified:** exits 2 with a clear message when no code exists yet.
**Files:** `nursery-api/scripts/dev-otp.js`
**Class:** Build, tooling and process · **Status:** FIXED (committed)

### BUG-016 — The storefront had no help or policy pages, error boundary or crawl files · MEDIUM · web
**Symptom:** no FAQ, shipping, returns, privacy, terms or contact page; no
`error.tsx` or `loading.tsx`; no sitemap, robots or manifest; the public footer
linked to the admin console.
**Cause:** never built.
**Fix:** six pages on a shared `InfoPage`, route error boundary, store skeleton,
`sitemap.ts` (89 URLs), `robots.ts` (disallows account, cart, checkout, auth,
admin, dashboard, nurseries, partner), `manifest.ts`, `icon.png`; footer now links
help pages and no longer links `/admin`.
**Found by:** the completeness audit in `docs/state-of-the-system.md`.
**Verified:** typecheck and eslint clean; all new routes return 200 on the dev server; sitemap lists 89 URLs; the shipping page contains no nursery or partner wording. Layout looked at on desktop in the browser pane only. **The policy wording is a draft for the owner and a lawyer; it states no figures the owner has not decided.**
**Files:** `nursery-web/apps/web/src/app/(store)/{faq,shipping,returns,contact,privacy,terms}/page.tsx`, `components/site/InfoPage.tsx`, `app/{error,sitemap,robots,manifest}.ts(x)`, `app/(store)/loading.tsx`, `components/site/Footer.tsx`
**Class:** Unwired features and dead paths · **Status:** FIXED (working tree)

### BUG-001 — React warned about a state update on an unmounted component · MEDIUM · web
**Symptom:** on every page load the console carried
`Can't perform a React state update on a component that hasn't mounted yet.`
It always appeared alongside a hydration failure.
**Cause:** `Header` closed its three overlays by calling `setState` in the
render body when `pathname` changed. That pattern is legal and documented —
until React re-renders the tree from scratch, which it does when hydration
fails, and then it is a state update against a component that has not mounted.
The hydration failure itself was **not ours** (see BUG-A01).
**Fix:** derive instead of write. `Header` now stores `{path, menu, drawer,
search}` in one state object and computes the visible value as
`overlays.path === pathname ? overlays : closed`. Same no-flash behaviour, no
render-phase update, and the warning has no mechanism left to fire from.
**Found by:** reading the console on a fresh load, then stashing the working
tree and reloading to confirm the warning predated the session's changes.
**Verified:** console clean across `/`, `/plants`, `/collections`, `/account`
after the change. **Caveat:** the extension that caused the co-occurring
hydration failure was not present in the verification browser, so what was
confirmed is that the render-phase update is gone, not that the symptom was
re-observed disappearing under that exact trigger. A deliberate server-only
`<body>` attribute did not reproduce the mismatch — React tolerates extra
server attributes there.
**Files:** `apps/web/src/components/site/Header.tsx`
**Class:** React render-phase / hydration · **Status:** FIXED (working tree)

### BUG-002 — Care meters never filled on hover · MEDIUM · web
**Symptom:** the segmented meters in the plant card's hover panel stayed grey.
The transition *delays* were applied correctly, so the selector was matching —
only the colour was not.
**Cause:** the pip carried a Tailwind `bg-line-strong/55` class. Tailwind v4
puts utilities in a **later cascade layer** than `@layer components`, and a
later layer wins regardless of specificity. Every fill rule was being
outranked by a single utility class.
**Fix:** both the resting and filled colours moved into `.meter > span` /
`.meter > [data-on]` in `globals.css`; the pip carries no `bg-*` class.
**Found by:** reading `getComputedStyle` on the pips while hovered and noticing
`transitionDelay` was right but `backgroundColor` was the resting value — which
rules out the selector and points at the cascade.
**Verified:** re-read computed styles while hovered; filled pips report the
brand colour. Confirmed visually in a screenshot.
**Files:** `apps/web/src/app/globals.css`, `apps/web/src/components/plant/care.tsx`
**Class:** CSS cascade and layering · **Status:** FIXED (working tree)

### BUG-007 — Hover panel was unreadable at grid width · MEDIUM · web
**Symptom:** every value in the care panel truncated — "Bright, indi…",
"Every 8 d…", "Needs exp…".
**Cause:** the panel sat inside the photo at 62% width. In a four-up grid that
is about 120px for the readout.
**Fix:** rebuilt as an enlarged card that bleeds 1rem past each edge of the
cell, with the plant image on the left and the readout on the right; values
shortened to forms that fit honestly ("Bright", "8 days", "Expert") rather than
being clipped.
**Found by:** screenshot of the hover state.
**Verified:** screenshot after the change shows all three values complete;
measured panel 278px against a 250px card.
**Files:** `apps/web/src/components/plant/PlantCard.tsx`, `apps/web/src/components/plant/care.tsx`, `apps/web/src/app/globals.css`
**Class:** Layout overflow · **Status:** FIXED (working tree)

### BUG-008 — Curtain and hover card risked horizontal page scroll · HIGH · web
**Symptom:** none observed — caught before it shipped. The page curtain is
150vw wide and the hover card bleeds past its grid cell; either could extend
the document's scrollable width and give the whole site a horizontal scrollbar.
**Cause:** fixed and absolutely positioned elements wider than their container.
**Fix:** curtain is `position: fixed` (which does not contribute to scrollable
overflow in Chrome) and the hover bleed is capped at 1rem, below the 1.25rem
grid gap and 2rem container padding.
**Found by:** asking the question before trusting it, then measuring
`document.documentElement.scrollWidth` against `innerWidth` in all three
curtain phases and with a hover card open on the leftmost and rightmost column.
**Verified:** `scrollWidth` 1425 against `innerWidth` 1440 in every case —
unchanged from the baseline, which is the scrollbar.
**Files:** `apps/web/src/app/globals.css`
**Class:** Layout overflow · **Status:** FIXED (working tree)

### BUG-009 — The logo was redrawn instead of used · MEDIUM · web
**Symptom:** the mark in the header and curtain was a hand-drawn SVG monstera
that did not match the client's logo. Two attempts to draw it read as a fern
and then as a fir tree.
**Cause:** the logo was supplied as an image and the response was to
reconstruct it in code rather than use it. The brand is the artwork; an
approximation of it is a different logo.
**Fix:** use the file. `tools/build-logo.js` converts the supplied JPEG to a
transparent PNG (flood the background in from the border, bleed the foreground
colour into the cleared edge, then upscale so the alpha edge is smooth) and
`BrandMark` renders it through `next/image`. On the curtain it sits on a
paper disc, because the artwork's thin dark ring all but vanishes on forest
green.
**Found by:** the client, after two redraws. Worth stating plainly: supplied
assets are inputs, not references.
**Verified:** composited the output on `#fbfaf7` and `#1f4733` and inspected
both; no halo, 67KB, 512x512 with alpha. Screenshot of header and curtain.
**Files:** `apps/web/src/components/site/BrandMark.tsx`, `apps/web/public/brand/logo.png`, `tools/build-logo.js`
**Class:** Wrong input used · **Status:** FIXED (working tree)

### BUG-010 — White-threshold transparency left a halo on dark grounds · LOW · web
**Symptom:** the first transparent PNG of the logo showed a grey blocky halo
around the leaf on the curtain.
**Cause:** the conversion thresholded each pixel independently on "is it
white-ish". JPEG ringing around the artwork is neither white enough to clear
nor coloured enough to keep, so it survived at partial alpha carrying its grey.
**Fix:** flood-fill the background from the border instead of thresholding, so
connectivity rather than colour decides what is background — and bleed the
foreground colour outward before applying alpha, so the upscale ramps alpha
over leaf-coloured pixels rather than white ones.
**Found by:** compositing the PNG onto `#1f4733` and looking at it, which is
the only way this class of defect shows up.
**Verified:** re-composited after the change; halo gone. File also dropped from
342KB to 67KB.
**Files:** `tools/build-logo.js`
**Class:** Image processing · **Status:** FIXED (working tree)

---

## Accepted

### BUG-A01 — `cz-shortcut-listen` hydration failure · LOW · web
**Symptom:** `Hydration failed because the server rendered HTML didn't match
the client` on every page, naming `cz-shortcut-listen="true"` on `<body>`.
**Cause:** a browser extension (ColorZilla) injecting an attribute before React
hydrates. Not our code.
**Why accepted:** nothing in the repo causes it and nothing in the repo can
prevent it for an arbitrary extension. `suppressHydrationWarning` on `<body>`
would hide it, and would also hide a real `<body>` mismatch — a worse trade.
**Verified:** reproduced on a clean tree with the session's changes stashed;
absent entirely in a browser without the extension.
**Files:** — **Class:** Environment noise · **Status:** ACCEPTED

### BUG-A02 — Logo source art is a 271px JPEG · LOW · web
**Symptom:** the mark ships as a 512px PNG upscaled from a 271px JPEG. At
`clamp(5.5rem, 11vw, 8rem)` on a 2x display the curtain draws it at 256px,
which is right at the source's real detail limit.
**Why accepted:** it holds at every size the site actually uses, and the fix is
not a code change — it needs the original vector or a larger export from the
client. Logged so the request is on record rather than rediscovered.
**Verified:** inspected at 46px (header) and 128px (curtain) at 1x; no visible
softness. Not verified on a 2x display.
**Files:** `apps/web/public/brand/logo.png`
**Class:** Image processing · **Status:** ACCEPTED

---

## Not yet reviewed

Areas no sweep has been run over. These are not clean; they are unexamined.

- `nursery-web/apps/web/src/app/admin/**` and `app/dashboard/**`: they render
  fixtures and none of their controls write anywhere.
- The nursery enquiry inbox (`components/dash/EnquiryInbox.tsx`): the white-label
  decision removed buyer-to-nursery messaging from the storefront; whether the
  dashboard keeps it has not been decided.
- The 3D hero's fallback path when the Draco decoder CDN is unreachable.
- Accessibility beyond what was changed: no screen-reader pass, no keyboard
  walkthrough of the dashboard or admin console.
- Every form on `/partner`: none of them submit anywhere.
- hi / mr / pa translations: untranslated copy has not been counted.
- Load and capacity: nothing is load-tested.
- A possible lock-out: an access cookie that is present but no longer valid keeps `/sign-in` redirecting away until it expires (at most about 15 minutes). Plausible from `proxy.ts`, **not reproduced**.
- `SearchOverlay`, the admin and dashboard pages, the catalogue raw SQL, the outbox relay and partner internals were not read in the 22 Nov audit.
