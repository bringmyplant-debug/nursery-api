# Bring My Plants — project context

> **This file lives in `nursery-api` and is maintained here.**
>
> It describes both repositories, not one. `nursery-api` is the hub the storefront
> talks to, and the repo where the other shared handoff documents live
> (`Bugs.md`, `SESSION-LOG.md`, `HANDOVER.md`, `ACTIONS.md`). Keeping them
> together means a session that pulled one repo is not reading a stale copy of the
> project's own description. It moved here from `nursery-web` on 22 November 2026.

**Handoff document.** Read this before touching either repository. It is the
shortest path from "I have the code" to "I can make a safe change". Everything
here is verified against the code, not remembered.

> **Keep this current.** Update it in the same commit as any change to
> architecture, invariants, status, or blockers. A stale handoff is worse than
> none — it is believed.

**Last updated:** 22 November 2026 (microservices backend, phone-OTP sign-in,
white-label storefront, six GLB hero plants, deployment guide)

---

## 1. What this is

An online plant shop for India. Buyers browse one canonical catalogue, see prices
for their own city, and fill one basket. Behind the shop, partner nurseries hold
the stock; **the buyer never sees a nursery name**. To them the site is the seller.

- **Brand:** Bring My Plants (was "Nursery Co." until 18 Oct 2026)
- **Seller identity:** hidden from buyers on purpose (decision, Nov 2026). Prices are
  set by the platform, one price per size per city, and an order ships from the
  nearest nursery stock. Nursery pages (`/nurseries/*`) are admin-only.
  **Open compliance question:** GST invoices and Indian e-commerce rules generally
  need the actual supplier named. Resolve before taking real orders
  (see `docs/state-of-the-system.md`).
- **Revenue:** nursery subscriptions; `DEFAULT_COMMISSION_BPS` in `lib/commerce.ts`
  exists for a platform margin. The model is not final.
- **Currency:** INR only. Money is integer paise everywhere (`lib/money.ts`).
- **Geography rule:** city *lookup* is country-wide; only *coverage* is restricted
  to six cities. Do not narrow the search list to the covered set.

### The one constraint that makes the product work

A nursery can never create a plant. It attaches stock to a plant that already
exists in the admin catalogue. Break that and the same monstera exists fourteen
times and the proposition collapses. Enforced by foreign-key shape in the
schemas, not by convention.

## 2. The two repositories

| Repo | Stack | Purpose |
|---|---|---|
| `nursery-web` | Next.js 16 (App Router), React 19, Tailwind v4, TypeScript, three.js | Storefront, nursery dashboard, admin console (`apps/web`). `apps/api` is the **old monolith**, kept until cutover; do not extend it |
| `nursery-api` | Node 22, NestJS 12, Prisma 7, PostgreSQL 17 + PostGIS, NATS JetStream, vitest, Turborepo | The backend as services |

Backend services (each owns its own database; they never read each other's tables):

| Service | Port | Owns |
|---|---|---|
| gateway | 4000 | The only public entry; explicit allow-list of paths; per-IP rate limits |
| partner | 4101 | Nurseries, plans, subscriptions, sellability |
| inventory | 4102 | Stock per nursery, buyable totals per city |
| catalogue | 4103 | Plants, variants, per-city prices, collections |
| identity | 4104 | Phone-OTP sign-up/sign-in, sessions, signed tokens (see `docs/AUTH.md`) |

Run it: `README.md` (local) and `docs/DEPLOYMENT.md` (production). Local order:
`npm run infra:up`, `npm run build`, `npm run db:migrate`, `npm run db:seed`, start
the five services, then `npm run dev` in `nursery-web`. Sign-in test numbers print
their code with `npm run otp -- <phone>` (any shell).

### Status, honestly

- **Built and verified:** sign-up/sign-in/refresh/logout/profile, role gating, the
  gateway, the catalogue/partner/inventory services and their event flow, the
  storefront UI.
- **The storefront still renders from fixtures** in `apps/web/src/lib/data/`, not
  from the catalogue service. The service exists, is seeded from the same data,
  and serves `/v1/plants`, `/v1/plants/:slug`, `/v1/categories`, `/v1/collections`.
  Two sources of truth, kept in step by hand. Cutting `lib/catalog.ts` over to the
  gateway is the next structural piece of work.
- **There is no order service.** Checkout shows the quote and a disabled button.
  No orders, payments, addresses or saved plants exist server-side.
- **Not deployed anywhere.** No Dockerfiles, no CI.

## 3. Where things live

```
nursery-web/apps/web/src/
├── app/
│   ├── (store)/          storefront: Header, Footer, page curtain
│   ├── (auth)/           sign-in and sign-up, own layout
│   ├── admin/            admin console, own layout (ADMIN role)
│   ├── dashboard/        nursery dashboard, own layout (nursery membership)
│   ├── layout.tsx        fonts, metadata
│   └── globals.css       ALL design tokens and component classes
├── components/           motion/ plant/ site/ ui/ auth/ cart/ hero/ dash/ product/
├── lib/
│   ├── auth/             session, cookies, Server Actions, gateway client
│   ├── data/             the fixtures (plants, nurseries, variants, ...)
│   ├── catalog.ts        every read the storefront makes
│   ├── commerce.ts       quote(), tax, delivery
│   ├── cart.tsx          browser basket (id + quantity only)
│   └── i18n/             en, hi, mr, pa dictionaries
└── proxy.ts              silent session refresh and route gating

nursery-api/
├── gateway/  services/{partner,inventory,catalogue,identity}/
├── packages/contracts/   the event catalogue (the only thing services share)
├── packages/platform/    outbox, idempotent consumers, NATS adapter, bootstrap
├── scripts/              generate-jwt-keys, dev-otp, verify-*.js (live checks)
├── seed-data/            fixtures shared by every seed script
└── docs/                 ARCHITECTURE, AUTH, DEPLOYMENT, events, adr/
```

`globals.css` is load-bearing. Do not add a second stylesheet.

## 4. Invariants

These are not style preferences. Breaking one causes a defect.

1. **Money is integer paise.** Never a float. `formatINR` takes paise.
2. **A nursery never creates a plant.** See §1.
3. **City lookup is country-wide, coverage is not.** `CITIES_INDIA` in
   `lib/data/cities.ts` is the search list; `CITIES` in `lib/brand.ts` is the
   six covered cities shown as suggestions. They are different lists on purpose.
4. **Server and client must render the same string.** Mock data is generated
   with a seeded PRNG (`seeded()` in `lib/utils.ts`) and "today" is pinned
   (`TODAY`), because `Math.random()` or `Date.now()` here is a hydration
   mismatch. Locale and timezone are pinned in `formatDate`.
5. **`CityPicker` must not use `useSearchParams`.** It renders in the layout;
   that hook would opt every route out of static rendering. It reads the URL
   through `useSyncExternalStore` instead.
6. **No `setState` during render.** See Bugs.md BUG-001. Derive instead.
7. **Reveal-hidden state is gated on `.rv-ready`.** If the motion bundle never
   runs, every section must still be visible. "No JS" means "no animation",
   never "no content".
8. **Durations come from tokens**, never from a literal in a component.

## 5. The motion system

Modelled on mioryde.com, adapted to this brand. Three pieces, all in
`components/motion/` plus `globals.css`:

| Piece | Where | What |
|---|---|---|
| Page curtain | `PageCurtain.tsx`, `.curtain` | Forest-green panel sweeps across on navigation, carrying the logo lockup. Intercepts link clicks in the **capture** phase and stops propagation, which is what keeps `next/link` from navigating out from under it. |
| Scroll reveals | `MotionRuntime.tsx`, `[data-rv]` | One IntersectionObserver for the page. Sections rise and settle on first entry; `--d` staggers within a group. |
| Scroll rule | `MotionRuntime.tsx`, `.scroll-rule` | Reading-position hairline, `scaleX(var(--sp))`. |

Two duration tiers, and the distinction is **who started it**: anything the
reader caused by pointing resolves inside 200ms (`--motion-tap`,
`--motion-panel`); anything the page volunteers may take longer
(`--motion-reveal`, the curtain). Reduced motion disables the curtain
interception entirely and never arms the reveal hidden state.

### Curtain timing, and why

`COVER_MS` 520, `HANDOFF_MS` 340, `CLEAR_MS` 620, `BAILOUT_MS` 2800.
Navigation starts at 340ms — once the panel has crossed the viewport, not when
it finishes decelerating — so the last stretch of the sweep is spent on the
route instead of idling. The bailout exists because a route that never resolves
would otherwise strand the reader behind a green wall.

## 6. The plant card hover

The single most intricate piece of UI. On hover in a grid or rail:

- every other card dims to 42% and desaturates (`[data-dim-siblings]`)
- an **enlarged care card** opens over the hovered one: plant image left, care
  profile right, with segmented meters that fill left-to-right

The card bleeds `--bleed: 1rem` past each edge of its grid cell. That is tuned,
not arbitrary: the grid gap is 1.25–1.5rem and the container padding is 2rem, so
1rem is absorbed and no column can push the page into a horizontal scroll.
**Raising it past 1.5rem would.** The rail sets `--bleed: 0` because it scrolls
horizontally and a bleeding card there would widen the scroll track.

Pointer-only and >= 48rem. On touch the inline care row under the photo is the
only readout, which is why that row must not be removed.

### Cascade-layer trap

Tailwind's utilities sit in a **later cascade layer** than `@layer components`.
A `bg-*` class on an element outranks every rule in `components` regardless of
specificity. This bit the care meters once (BUG-002): the pips had
`bg-line-strong/55` and never filled. Colours for anything with a
component-layer state rule must be declared in the stylesheet, not as utilities.

## 7. The logo

`apps/web/public/brand/logo.png` **is the client's artwork**, not a redraw. It
comes from a 271px JPEG on solid white; `tools/build-logo.js` turns that into a
transparent 512px PNG:

1. Flood the background in from the border with a generous tolerance. The
   background is one connected region — it reaches the inside of the ring through
   the gap the stem leaves — so the fill takes all of it, JPEG ringing included,
   while the white veins enclosed by the leaf are never reached and stay white, as
   they are in the source.
2. Bleed the foreground colour three pixels outward into the cleared region.
   Without this, upscaling ramps alpha over pixels whose RGB is still the white
   they were blended with, and the mark wears a pale halo on the curtain.
3. Upscale with lanczos, which turns the binary mask into a smooth alpha edge.

A first attempt thresholded every pixel on "is it white-ish" instead, and left a
grey halo (Bugs.md BUG-009). **If the source art changes, re-run the script. Do not
hand-draw the mark** — that was tried and it is not what the brand is.

On the curtain the mark sits on a paper disc (`BrandMark badge`). The artwork's
own ring is a thin dark line that all but vanishes on forest green, and the ring is
the half of the logo that makes it a logo; the disc gives it back its ground
without recolouring the art.

## 8. Data model notes

`Plant.season` (`summer | winter | monsoon | all-season`) was added 18 Oct 2026
from the client's intake spreadsheet, which is a **vocabulary sheet** — each
column lists the allowed values for an attribute — not per-plant rows. The three
care meters project `light`, `waterEveryDays` and `difficulty` onto a common
0–5 scale in `components/plant/care.tsx`; water derives from the cadence rather
than the `water` enum because the cadence carries finer resolution.

Adding a field to a plant means touching **five** places:
`lib/types.ts` → `lib/data/plants.ts` → the catalogue service's `prisma/schema.prisma` + a migration →
`seed-data/plants.json`. The catalogue service uses raw SQL, so a new column also
needs adding to the `base` CTE select and to `PlantRow`.

## 9. Known gaps

The live list, with order, is `docs/state-of-the-system.md`. In short: fixtures
instead of the catalogue API, no order/payment/address/saved-plant backend, no
deployment assets, tests only on the auth helpers in the web app, untranslated
copy in hi/mr/pa, and the seller-disclosure compliance question.

## 10. Sign-in and sign-up

Phone-number OTP, one flow for both (design and threat model: `docs/AUTH.md`).

- Pages: `src/app/(auth)/sign-in`, `sign-up`. Form: `components/auth/AuthFlow.tsx`;
  every step is a Server Action in `lib/auth/actions.ts`.
- Session: httpOnly cookies only (`lib/auth/cookies.ts`). `src/proxy.ts` renews a
  missing access cookie from the refresh cookie and gates `/account`, `/dashboard`,
  `/admin`. Pages and Server Actions re-check (`lib/auth/session.ts`): the proxy is
  a convenience, not the security boundary.
- `/admin` needs the ADMIN role (others get 404); `/dashboard` needs a nursery
  membership from the partner service.
- The web server talks to the gateway only: `GATEWAY_URL` (server-side, default
  http://localhost:4000). Whatever fronts Next.js in production must set an honest
  X-Forwarded-For; the gateway rate-limits per client IP.
- `next` redirects go through `lib/auth/safe-redirect.ts`; never redirect to a URL
  parameter any other way.
- The account page shows honest empty states for saved plants, addresses and
  enquiries. Do not reintroduce the fixture buyer there.

## 11. Related documents

| File | What |
|---|---|
| `SESSION-LOG.md` | **Read first.** Where the last session stopped and what is NEXT |
| `HANDOVER.md` | How the owner wants you to work |
| `Bugs.md` | Every defect found, with cause, fix and verification |
| `ACTIONS.md` | Short commands (`/harden`, `/verify`, ...) and the standing rules |
| `docs/state-of-the-system.md` | What is left, by category |
| `docs/ARCHITECTURE.md`, `docs/AUTH.md`, `docs/events.md`, `docs/adr/` | Backend design |
| `docs/DEPLOYMENT.md` | Hosting, accounts and the launch checklist |
| `nursery-web/DESIGN.md` | Visual system: tokens, typography, motion budget, the bans |
