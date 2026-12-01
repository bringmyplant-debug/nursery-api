# Deploy to AWS, step by step

One EC2 server runs everything in Docker (web, gateway, four services, NATS,
Caddy for HTTPS). The database is Amazon RDS. Region: **Asia Pacific (Mumbai)
`ap-south-1`** for everything.

```
internet ──443──▶ Caddy ─▶ web ─▶ gateway ─▶ identity / partner / inventory / catalogue
                                              │                      │
                                              └──── NATS             └──▶ RDS PostgreSQL
```

Only Caddy is public. **Verified locally (2 Dec 2026, Docker Desktop):** both images
build; the full compose stack starts; all four services and the gateway report
healthy; the web container reaches the gateway; Caddy serves HTTPS with the
security headers; migrations apply to **empty** databases (what a fresh RDS is);
only Caddy publishes ports. **Not verified:** the RDS provisioning script
against RDS, MSG91, a real certificate from Let's Encrypt, and anything on an EC2
server. The first AWS deploy is the first real test; report failures with output.

## 0. Before you start

- Commit and push both repos (`nursery-api`, `nursery-web`) to **private** GitHub repos.
- A domain you control (DNS access).
- Do not use the AWS root login day to day: enable MFA on it and create an admin IAM user.
- Console: top right, choose **Asia Pacific (Mumbai)**. Stay on it.

## 1. Security groups (EC2 → Network & Security → Security Groups)

1. `bmp-app`: inbound **80** and **443** from Anywhere (0.0.0.0/0), **22** from **My IP** only.
2. `bmp-db`: inbound **PostgreSQL 5432**, source = the security group `bmp-app`. Nothing else.

## 2. Database (RDS → Create database)

- Standard create, **PostgreSQL 17** (PostGIS is available on RDS).
- Template **Dev/test** (or Free tier if offered), **Single-AZ** to start.
- DB instance identifier `bmp-db`; master username `postgres`; **Auto generate a password** and save it.
- Instance class: `db.t4g.micro` or `db.t4g.small`. Storage gp3 20 GB, enable autoscaling.
- Connectivity: default VPC, **Public access: No**, security group `bmp-db` (remove `default`).
- Backups: automated, 7 days. Enable **deletion protection**.
- Create, wait for *Available*, copy the **endpoint** (`bmp-db.xxxx.ap-south-1.rds.amazonaws.com`).

## 3. Server (EC2 → Launch instance)

- Name `bmp-app`; **Ubuntu Server 24.04 LTS**; type **t3.medium** (4 GB; the Next.js build
  needs the memory); key pair: create one and keep the `.pem`; security group `bmp-app`.
- Storage 30 GB gp3.
- Then **Elastic IPs → Allocate → Associate** to this instance (so the address survives restarts).

## 4. DNS

At your DNS provider add an **A record**: `shop.yourdomain.com` → the Elastic IP.

## 5. Prepare the server

```bash
ssh -i your-key.pem ubuntu@ELASTIC_IP
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 git
sudo usermod -aG docker ubuntu && exit        # log out, then ssh back in
```

Clone both repos side by side (the web build context is `../nursery-web`):

```bash
mkdir -p ~/app && cd ~/app
git clone https://github.com/YOU/nursery-api.git
git clone https://github.com/YOU/nursery-web.git
cd nursery-api
```

## 6. Create the databases on RDS

Pick four passwords (letters and digits only) and keep them for step 7:

```bash
for s in partner inventory catalogue identity; do echo "$s $(openssl rand -hex 16)"; done
```

Provision (one database and one login per service; the same script the local stack uses):

```bash
docker run --rm \
  -e PGHOST=RDS_ENDPOINT -e PGSSLMODE=require -e PGPASSWORD='RDS_MASTER_PASSWORD' \
  -e POSTGRES_USER=postgres \
  -e PARTNER_DB_PASSWORD=... -e INVENTORY_DB_PASSWORD=... \
  -e CATALOGUE_DB_PASSWORD=... -e IDENTITY_DB_PASSWORD=... \
  -v "$PWD/docker/postgres/init:/init:ro" postgres:17 bash /init/01-service-databases.sh
```

Expect four `>> created nursery_...` lines.

## 7. Configure

```bash
cp .env.production.example .env.production
nano .env.production        # DOMAIN, the four database URLs, secrets
```

Generate the two secrets with `openssl rand -base64 48` (`INTERNAL_API_TOKEN`, `OTP_PEPPER`).
Do not paste them into chat or commit the file. The SMS values come from step 9.

The token-signing keys are created in step 8 (on this server only; never copy dev keys).

## 8. Build and start

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production build gateway web
# Token-signing keys, once. The identity service holds the private key.
mkdir -p .keys
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm --no-deps   -v "$PWD/.keys:/app/.keys" gateway node /app/scripts/generate-jwt-keys.js
docker compose -f docker-compose.prod.yml --env-file .env.production --profile tools run --rm migrate
docker compose -f docker-compose.prod.yml --env-file .env.production up -d
docker compose -f docker-compose.prod.yml ps
```

## 9. SMS (blocks sign-in)

In production the identity service **refuses to start** with the console SMS provider
(it would print codes in the log). You need an MSG91 account with DLT registration and an
approved OTP template, then set `SMS_PROVIDER=msg91`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`
in `.env.production` and `docker compose ... up -d`. The MSG91 adapter has never been run
against a real account; test with your own number first.

## 10. First admin

Sign up on the site with your own number, then promote it (substitute the number):

```bash
docker run --rm -e PGPASSWORD='IDENTITY_DB_PASSWORD' postgres:17 \
  psql "host=RDS_ENDPOINT dbname=nursery_identity user=svc_identity sslmode=require" \
  -c "UPDATE users SET role='ADMIN' WHERE phone='+91XXXXXXXXXX';"
```

## 11. Check it

- `https://shop.yourdomain.com` loads (Caddy fetches the certificate on first request).
- `docker compose -f docker-compose.prod.yml logs -f identity gateway`.
- The gateway is not reachable from outside: `curl http://ELASTIC_IP:4000` must fail.

## 12. Afterwards

- Billing → **Budgets**: a monthly cost budget with an email alert.
- RDS → confirm the automated backup ran. Test a restore once.
- Update: `git pull` in both repos, then `build gateway web`, `run --rm migrate`, `up -d`.
- Not included yet: monitoring, log shipping, the web app's orders and payments.
