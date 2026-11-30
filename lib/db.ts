import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";
import { PrismaClient as PgPrismaClient } from "./generated/prisma-pg/client";

// Reuse one client across hot reloads in dev, otherwise handles pile up.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Supabase Postgres when SUPABASE_DB_URL is set, otherwise a local SQLite file. */
export const usingSupabase = /^postgres(ql)?:\/\//.test(process.env.SUPABASE_DB_URL?.trim() ?? "");

function makeClient(): PrismaClient {
  if (usingSupabase) {
    // Same models generated from the same schema (scripts/gen-pg-schema.mjs), so the APIs match.
    const pg = new PgPrismaClient({ adapter: new PrismaPg({ connectionString: process.env.SUPABASE_DB_URL!.trim() }) });
    return pg as unknown as PrismaClient;
  }
  const url = process.env.DATABASE_URL ?? "file:./prisma/dev.db";
  return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
}

export const prisma = globalForPrisma.prisma ?? makeClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
