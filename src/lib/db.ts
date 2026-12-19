import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  // NETLIFY_DATABASE_URL is provided automatically when the site uses Netlify DB.
  const connectionString = process.env.DATABASE_URL ?? process.env.NETLIFY_DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

export const db = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export type DB = typeof db;
export type Tx = Parameters<Parameters<DB["$transaction"]>[0]>[0];
