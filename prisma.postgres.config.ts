import "dotenv/config";
import { defineConfig } from "prisma/config";

// Supabase (Postgres) variant. Used only when SUPABASE_DB_URL is set; see README "Supabase".
export default defineConfig({
  schema: "prisma/postgres/schema.prisma",
  migrations: {
    path: "prisma/postgres/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.SUPABASE_DB_URL || "postgresql://placeholder:placeholder@localhost:5432/placeholder",
  },
});
