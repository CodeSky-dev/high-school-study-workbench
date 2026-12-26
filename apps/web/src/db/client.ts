import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

export type Database = NeonDatabase<typeof schema>;

let cached: Database | null = null;

export function getDatabaseUrl(): string | null {
  return process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? null;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

export function getDb(): Database {
  if (cached) return cached;
  const url = getDatabaseUrl();
  if (!url) throw new Error("DATABASE_URL 未配置");

  if (!neonConfig.webSocketConstructor && typeof globalThis.WebSocket === "function") {
    neonConfig.webSocketConstructor = globalThis.WebSocket;
  }

  const pool = new Pool({ connectionString: url });
  cached = drizzle(pool, { schema });
  return cached;
}
