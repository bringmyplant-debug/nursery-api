# Session log

Newest first. One entry per session that stops with work in flight, at a limit or
parked. Written for the *next* session, which cannot see the conversation.

Keep an entry to: what was being done, where exactly it stopped, what is
uncommitted, and what is blocked on the owner. End with a **NEXT** section: the
`continue-forward` script prints it.

---

## 2026-12-02 — AWS deployment files and guide

Owner was in the AWS console asking for step-by-step deployment. Added: `nursery-api/Dockerfile` (one image for gateway and the four services), `.dockerignore`, `docker-compose.prod.yml` (web, gateway, services, NATS, Caddy; only Caddy publishes ports; RDS for Postgres), `Caddyfile`, `scripts/migrate-prod.sh`, `.env.production.example`, `nursery-web/Dockerfile` + `.dockerignore`, `output: "standalone"` in `next.config.ts`, and `docs/DEPLOY-AWS.md`. The RDS provisioning script gained `GRANT role TO CURRENT_USER` (RDS's master user must be a member of a role to own a database as it).
**Verified:** web standalone build runs outside Docker (pages, static, /draco, prod headers incl. HSTS all 200/present); compose file parses; shell scripts pass `sh -n`/`bash -n`; tsc clean.
**Update, same day, with Docker running:** both images build; the full prod compose stack ran locally (services healthy, gateway to all four, web to gateway, Caddy HTTPS + headers, only Caddy publishes ports); migrations apply to empty databases. Found and fixed: (1) `prisma migrate deploy` rejected the empty `shadowDatabaseUrl` that every `prisma.config.ts` set (BUG-025); (2) the web app's tests relied on test types that only existed because the retired monolith installs them, so an isolated web install could not type-check (BUG-026); (3) the image lacked OpenSSL for Prisma's migration engine. **Still NOT verified:** the RDS script against RDS, MSG91, Let's Encrypt, anything on EC2. Order of `build` vs `up` matters (documented). Whole dependency tree is in the runtime image (Prisma CLI needed for migrations): slimming is later.
**Uncommitted:** all of it, plus everything from the audit entry below.

### NEXT

1. Follow the owner's first real AWS deploy output; fix what it finds.
2. Order service, addresses, payments: still blocked on the owner's payment and seller-disclosure decisions (see state-of-the-system).
3. Then the items in the audit entry below.

---

## 2026-11-22 (later) — audit and seven improvement loops

Asked for a full audit then plan, self-review, and plan/execute/test loops. Plan, self-critique and results are in `docs/AUDIT-2026-11-22.md`. Defects logged as BUG-017 to BUG-024 in `Bugs.md` (5 open, 19 closed, 2 accepted).

**Done and tested:** Next 16.3.8 to 16.4.6 (critical advisory), real browser sign-in re-verified; security headers (CSP report-only, no violations seen on home/hero/plants/sign-in); global OTP SMS budget (112 identity tests, rebuilt and restarted identity, `verify:auth` 42/42); stray and oversized images removed, Draco self-hosted; `effect` override (audit 0); `.github` CI and Dependabot in both repos.
**Reverted:** a shorter `getSession` timeout (would sign people out of gated pages when identity is slow).
**Not verified:** the CI workflows have never run; the About-page photo was not looked at after the change; the CSP is not enforcing; mobile layout of the new help pages; BUG-022 not bisected. `docs/DEPLOYMENT.md` now recommends a private gateway but nothing is deployed.
**Environment:** the 5 backend services were started in the background for testing (ports 4000, 4101-4104) and the web preview on 3000; they may still be running. Python works only as `py`.
**Uncommitted:** everything above, in both repos (including `git rm` of the stray `src/app/public` and the old PNG, which are staged deletions). Nothing committed since `e3b7c7f` (api) and `16461e0` (web).

### NEXT (supersedes the NEXT below)

1. Owner decisions: payment provider and COD; seller disclosure on invoices. Still gate the order service.
2. Dockerfiles for the five services and the web app, and a production compose with only the web app exposed; build at least one image to prove it.
3. Push to GitHub and read the first CI run; fix whatever it finds. Then flip the CSP to enforcing after a clean real-deploy pass.
4. Profile-hint cookie to remove the per-page identity call (BUG-023 context), then the catalogue cut-over and static rendering.
5. Then the order service (see the NEXT below).

---

## 2026-11-22 — documentation system, help pages, deployment guide

### What was done

- **Documentation system** modelled on the MioRyde project, adapted. Hub is
  `nursery-api`: `SESSION-LOG.md`, `HANDOVER.md`, `context.md` (rewritten: it still
  described the monolith and "no auth"), `Bugs.md` (migrated and recounted: 2 open,
  14 closed, 2 accepted, entries 011 to 016 added), `ACTIONS.md`,
  `docs/state-of-the-system.md`, `tools/continue-forward.js`,
  `.claude/commands/continue-forward.md`. `nursery-web` keeps stubs
  (`context.md`, `Bugs.md`) pointing here, plus `CLAUDE.md`/`AGENTS.md`. The
  workspace root `E:\Projects\nursery-co\CLAUDE.md` and `AGENTS.md` are session-start
  pointers; **that folder is not a git repo, so they are not versioned.**
- **Storefront completeness** (BUG-016): FAQ, shipping, returns, contact, privacy,
  terms on a shared `components/site/InfoPage.tsx`; `app/error.tsx`,
  `app/(store)/loading.tsx`, `sitemap.ts`, `robots.ts`, `manifest.ts`, `icon.png`;
  footer lists the help pages and no longer links `/admin`; the nursery WhatsApp
  template uses `BRAND.name`.
- Deployment guide: `docs/DEPLOYMENT.md`.
- Verified: `tsc` and `eslint` clean; new routes return 200 on the dev server;
  sitemap has 89 URLs; the shipping page has no nursery or partner wording;
  layout viewed on desktop in the browser pane only.

### Not verified

- The mobile layout of the new pages was not looked at.
- The `continue-forward` NEXT extraction was only run against an empty log; it is
  exercised for real by this entry.
- Policy text is a draft and states no business figures. It must be reviewed.

### Uncommitted

Both repos have uncommitted work: `nursery-api` (docs, tools, `.claude`, `Bugs.md`,
`context.md`, this file, `CLAUDE.md`/`AGENTS.md`) and `nursery-web` (the help pages,
`InfoPage`, error/loading/sitemap/robots/manifest/icon, footer, stubs). The owner
commits; nothing was committed this session after `e3b7c7f` (api) and `16461e0` (web).

### Blocked on the owner

1. Payment provider, and whether cash on delivery launches first.
2. Seller disclosure on GST invoices (needs an accountant or lawyer).
3. Review of the draft policy pages.
4. Domain, MSG91 DLT registration, cloud accounts (see `docs/DEPLOYMENT.md` §4).

### NEXT

1. Run `node tools/continue-forward.js` and read `docs/state-of-the-system.md`.
2. Get the owner's answers on payments (COD first or a gateway) and seller
   disclosure. They gate the order service.
3. Extend the catalogue service to serve variants, per-city prices, seeds and
   accessories, then cut `nursery-web/apps/web/src/lib/catalog.ts` over to the
   gateway (closes BUG-003; remove the footer "Demo frontend" line).
4. Then the order service, addresses, checkout, order history.
5. Dockerfiles and CI are independent of the above and can start any time.
