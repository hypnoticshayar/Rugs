/**
 * Creates (or promotes) an administrator account. Safe for production.
 *
 *   npm run admin:create -- --email you@example.com --name "Your Name"
 *
 * The password is read from ADMIN_PASSWORD; if unset, a strong random password is
 * generated and printed once. Existing accounts are promoted to ADMIN without
 * changing their password.
 */
import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/client";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = (arg("email") ?? process.env.ADMIN_EMAIL)?.trim().toLowerCase();
  const name = arg("name") ?? process.env.ADMIN_NAME ?? "Store Admin";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("Usage: npm run admin:create -- --email you@example.com [--name \"Your Name\"]");
    process.exit(1);
  }
  const connectionString = process.env.DATABASE_URL ?? process.env.NETLIFY_DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      await db.user.update({ where: { id: existing.id }, data: { role: "ADMIN", disabled: false, emailVerified: true } });
      await db.session.deleteMany({ where: { userId: existing.id } });
      console.log(`✓ ${email} is now an ADMIN (password unchanged; existing sessions signed out).`);
      return;
    }
    let password = process.env.ADMIN_PASSWORD;
    let generated = false;
    if (!password) {
      password = randomBytes(18).toString("base64url");
      generated = true;
    }
    if (password.length < 10) throw new Error("ADMIN_PASSWORD must be at least 10 characters.");
    const id = randomUUID();
    await db.user.create({
      data: {
        id,
        email,
        name,
        emailVerified: true,
        role: "ADMIN",
        accounts: { create: { id: randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(password) } },
      },
    });
    console.log(`✓ Admin account created: ${email}`);
    if (generated) console.log(`  Generated password (shown once — store it in a password manager): ${password}`);
    console.log("  Sign in at /login, then open /admin. Change the password from Account → Profile.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
