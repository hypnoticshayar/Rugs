import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // CLI commands (migrate, seed) prefer a direct, non-pooled connection when one is available.
    url:
      process.env["DIRECT_DATABASE_URL"] ??
      process.env["NETLIFY_DATABASE_URL_UNPOOLED"] ??
      process.env["DATABASE_URL"] ??
      process.env["NETLIFY_DATABASE_URL"],
    // Only needed for `prisma migrate dev` against databases where Prisma cannot create one itself.
    shadowDatabaseUrl: process.env["SHADOW_DATABASE_URL"],
  },
});
