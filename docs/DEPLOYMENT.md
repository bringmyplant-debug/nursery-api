# Going live: what you need and where it runs

Plain-language checklist for taking Bring My Plants from your laptop to a public site. The code is ready to run in production, but **it ships without Dockerfiles, CI or hosting config**, so those are the first things to add (section 6).

## 1. The pieces

| Piece | What it is | Port | Needs |
|---|---|---|---|
| **Web** (`nursery-web/apps/web`) | Next.js storefront | 3000 | Node 22+, talks only to the gateway |
| **Gateway** | Single API entry point, rate limits | 4000 | **Keep it private** (see below): only the web server calls it |
| **Identity** | Phone OTP sign-in, JWT signing | 4104 | Postgres, NATS, private key, SMS provider |
| **Partner** | Nurseries and subscriptions | 4101 | Postgres, NATS, public key |
| **Inventory** | Stock per nursery | 4102 | Postgres, NATS |
| **Catalogue** | Plants, prices, search | 4103 | Postgres (PostGIS), NATS |
| **Postgres + PostGIS** | One server, four databases | 5432 | PostGIS extension is required |
| **NATS (JetStream)** | Event bus between services | 4222 | JetStream enabled |

Only the **web app** needs to be reachable from the internet. The browser never talks to the gateway; the Next.js server does. Put the gateway, the four services, Postgres and NATS on a private network. That removes the whole public API surface at once: no direct hits on `/v1/auth` to run up SMS cost, no public `/docs/openapi.json` or `/health`, no CORS to get wrong. Make the gateway public only if a mobile app that calls it directly is added. The gateway still rate-limits per client IP, taken from the `X-Forwarded-For` the web server forwards.

## 2. Recommended setup (launch, India)

Pick the Mumbai region everywhere so your users and your database are close.

| Need | Recommended | Notes |
|---|---|---|
| Web app | **Vercel** (or any Node host) | Easiest for Next.js. Set `GATEWAY_URL` to the gateway's HTTPS address. |
| Backend (5 Node processes) | **One small VM** with Docker Compose (AWS Lightsail / EC2 Mumbai, DigitalOcean Bangalore, Hetzner) | 2 vCPU / 4 GB RAM is enough to start. Cheapest and simplest. Move to containers on ECS, Fly.io, Render or Railway when you need to scale services separately. |
| Postgres + PostGIS | **Managed**: AWS RDS (Mumbai), Neon, or Supabase | Must support PostGIS. Backups and point-in-time recovery on. Do not run your production database in a Docker container on the same VM without a backup plan. |
| NATS | Run it on the same VM, or **Synadia Cloud** | Enable JetStream and persist its storage to disk. |
| HTTPS and domain | A domain + **Cloudflare** (free tier) in front of everything | Gives TLS, DDoS protection and a real client-IP header. |
| SMS (OTP) | **MSG91** | Needs DLT registration, see section 4. Takes days, start early. |
| Errors and logs | Sentry (errors), Better Stack or Grafana Cloud (logs) | Optional but strongly advised. |
| Images and 3D models | Served from the web app / Vercel for now | Move to a CDN bucket (S3 + CloudFront, or Cloudflare R2) when traffic grows. |
| Payments | **Razorpay** (or Cashfree) | **Not built yet.** Checkout does not take real money today. |

A realistic first-month bill is small: the VM and managed Postgres are the main costs. Check current prices on each provider's pricing page before committing.

## 3. Environment variables

### Shared by all four services (partner, inventory, catalogue, identity)
| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | 4101 / 4102 / 4103 / 4104 |
| `DATABASE_URL` | That service's own database and login role (one per service) |
| `NATS_URL` | e.g. `nats://nats:4222` |
| `INTERNAL_API_TOKEN` | A long random secret, **the same in all four services and the gateway** |

### Identity only
| Variable | Value |
|---|---|
| `JWT_PRIVATE_KEY_PATH` | Path to the private key. Only this service gets it. |
| `JWT_PUBLIC_KEY_PATH` | Public key path |
| `OTP_PEPPER` | 32+ random characters. Identity refuses to start with the dev value. |
| `SMS_PROVIDER` | `msg91` (`console` is refused in production) |
| `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`, `MSG91_OTP_VARIABLE` | From your MSG91 account |
| `OTP_MAX_PER_HOUR_GLOBAL`, `OTP_MAX_PER_DAY_GLOBAL` | Platform-wide ceiling on codes sent (defaults 1000 and 5000; 0 disables). Your worst-case SMS bill is bounded by these. Set them well above real peak traffic, because hitting them also blocks genuine sign-ins until the window moves. Alert on the log line `SMS budget reached` |

### Partner, and also identity
`JWT_PUBLIC_KEY_PATH` (verifies tokens).

### Gateway
`PARTNER_URL`, `INVENTORY_URL`, `CATALOGUE_URL`, `IDENTITY_URL` (the private addresses of those services), `INTERNAL_API_TOKEN`, and `TRUST_PROXY` set to match your proxy (see section 5).

### Web app
| Variable | Value |
|---|---|
| `GATEWAY_URL` | Public or private URL of the gateway |
| `NEXT_PUBLIC_PLANT_MODELS` | `glb` |

Generate secrets with `openssl rand -base64 48`. Keep them in your host's secret manager, never in git. Generate the JWT keys **on the production machine** with `node scripts/generate-jwt-keys.js`; never copy your dev keys.

## 4. Accounts and approvals to start now (these have lead time)

1. **Domain name** and DNS (Cloudflare recommended).
2. **MSG91 account + DLT registration.** Indian telecom rules require a registered sender ID and an approved OTP message template before any OTP SMS is delivered. This can take several days.
3. **Razorpay (or similar) business account**, needs KYC, GST and bank details. Required before you can take payments.
4. **Cloud account** for the VM and database, plus Vercel (or another web host).
5. **Legal pages:** privacy policy, terms, refund and shipping policy. You collect phone numbers, so India's data-protection law (DPDP Act) applies.
6. **Seller identity and GST invoicing.** The storefront no longer names nurseries. Indian e-commerce rules and GST invoices generally require the actual supplier or seller to be identified, so confirm with an accountant or lawyer how orders and invoices should show this before you take real orders.

## 5. Deploy steps (first time)

1. Create the managed Postgres. Enable PostGIS (`CREATE EXTENSION postgis;`). Create four databases and four login roles, one pair per service, using `docker/postgres/init/01-service-databases.sh` as the template. Each role should only be able to connect to its own database.
2. Start NATS with JetStream and a persistent volume.
3. On the VM, clone `nursery-api`, then:
   ```bash
   npm ci
   node scripts/generate-jwt-keys.js
   npm run build
   npm run db:migrate      # prisma migrate deploy, safe for production
   ```
   Seeding (`npm run db:seed`) loads demo data. Only run it if you want the demo catalogue; never in an environment with real data you care about.
4. Write each service's environment file with production values, then run the five processes under a supervisor (Docker Compose with `restart: always`, systemd, or PM2). Each starts with `node dist/main.js`.
5. Put a reverse proxy (Caddy or Nginx, or Cloudflare) in front of the **web app** for HTTPS (the gateway stays private). Set `TRUST_PROXY` so the gateway sees real client IPs; **a wrong value either breaks per-IP rate limits or lets attackers spoof their IP**. Close all ports except 80/443 and SSH.
6. Deploy the web app to Vercel (project root `apps/web`), set `GATEWAY_URL` and `NEXT_PUBLIC_PLANT_MODELS`, and attach your domain.
7. Smoke test: sign up with a real phone number (the OTP should arrive by SMS), browse a plant page, and check `/health` on each service.

## 6. Missing from the repo (build these before launch)

- **Dockerfiles** for the five backend services (multi-stage: build, then a slim runtime image), and a production `docker-compose.yml` that does not contain the dev passwords.
- **CI/CD** (GitHub Actions): lint, typecheck, test, build, deploy on merge to main.
- **Payments**: Razorpay integration, order records and webhooks.
- **Backups**: automated database backups and a tested restore.
- **Monitoring**: uptime checks on the gateway, error tracking, log shipping.
- **CI exists but has never run on GitHub**: `.github/workflows/ci.yml` in both repos (typecheck, lint, test, build, audit gate) and Dependabot. Push, then check the first run. The backend job skips database-backed tests; add a postgis service to include them.
- **Photos**: product photos currently come from Unsplash. Replace them with your own images before launch.

## 7. Launch checklist

- [ ] Domain, DNS and HTTPS working
- [ ] Production secrets set (`INTERNAL_API_TOKEN`, `OTP_PEPPER`), none of the dev values left
- [ ] Production JWT keys generated on the server
- [ ] MSG91 DLT approved and a real OTP received on a real phone
- [ ] Database backups on and a restore tested
- [ ] `TRUST_PROXY` correct and rate limits confirmed
- [ ] Only the web app publicly reachable (gateway, services, Postgres and NATS private)
- [ ] `Content-Security-Policy-Report-Only` reviewed on a real deploy, then switched to enforcing in `next.config.ts`
- [ ] `OTP_MAX_PER_HOUR_GLOBAL` / `OTP_MAX_PER_DAY_GLOBAL` set to numbers you can afford
- [ ] Payments integrated and a test order refunded end to end
- [ ] Privacy policy, terms, refund policy and seller/GST details published
- [ ] Error tracking and uptime alerts on
