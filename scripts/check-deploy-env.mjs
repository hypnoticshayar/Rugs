// Runs first in the Netlify build: stops with a clear message when required settings are missing,
// instead of a cryptic Prisma error further down.
const db =
  process.env.DIRECT_DATABASE_URL ||
  process.env.NETLIFY_DATABASE_URL_UNPOOLED ||
  process.env.DATABASE_URL ||
  process.env.NETLIFY_DATABASE_URL;

const missing = [];
if (!db) missing.push("a database: add Netlify DB (Extensions -> Neon / Netlify DB) or set DATABASE_URL");
if (!process.env.BETTER_AUTH_SECRET) missing.push("BETTER_AUTH_SECRET (a long random string)");

if (missing.length) {
  console.error("\nDeploy settings missing:\n" + missing.map((m) => "  - " + m).join("\n"));
  console.error("\nAdd them in Netlify: Site configuration -> Environment variables, then redeploy.\n");
  process.exit(1);
}
console.log("Deploy settings OK.");
