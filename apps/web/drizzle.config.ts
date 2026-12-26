import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "drizzle-kit";

// Load local env files when running drizzle-kit CLI (Next loads .env.local itself).
for (const file of [".env.local", ".env"]) {
  const fullPath = path.resolve(process.cwd(), file);
  if (existsSync(fullPath) && typeof process.loadEnvFile === "function") {
    try {
      process.loadEnvFile(fullPath);
    } catch {
      // Ignore malformed optional env files; DATABASE_URL check below handles absence.
    }
  }
}

const databaseUrl = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    // drizzle-kit generate works offline; migrate requires DATABASE_URL.
    url: databaseUrl ?? "postgresql://user:password@localhost:5432/daxue_desk",
  },
  strict: true,
  verbose: true,
});
