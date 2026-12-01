import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * Prisma CLI configuration. The URL lives here, not in schema.prisma
 * (Prisma 7); the running service gets its connection through a driver
 * adapter. Falls back to an empty string so `prisma generate`, which
 * never connects, works without a .env present.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: process.env.DATABASE_URL ?? "",
    // Only `prisma migrate dev` needs a shadow database. `migrate deploy` (production)
    // rejects an empty one, so leave the key out unless it is actually set.
    ...(process.env.SHADOW_DATABASE_URL ? { shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL } : {}),
  },
});
