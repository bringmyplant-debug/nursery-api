#!/bin/sh
# Apply every service's migrations (`prisma migrate deploy`: forward only, no
# prompts, never resets). Run inside the image via the compose `migrate` job.
set -eu
for svc in partner inventory catalogue identity; do
  upper=$(echo "$svc" | tr '[:lower:]' '[:upper:]')
  eval "url=\${${upper}_DATABASE_URL}"
  echo ">> migrating $svc"
  (cd "services/$svc" && DATABASE_URL="$url" npx prisma migrate deploy)
done
echo ">> done"
