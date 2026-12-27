import { Pool, neonConfig } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

export type Database = NeonDatabase<typeof schema>;

let cached: Database | null = null;
let schemaReady: Promise<void> | null = null;

// Idempotent DDL mirroring drizzle/0000_init_study_desk.sql and 0001_concerned_night_thrasher.sql.
// Vercel deployments typically only set DATABASE_URL without running `pnpm db:migrate`,
// so the first cloud request bootstraps the schema automatically.
const SCHEMA_DDL = [
  `CREATE TABLE IF NOT EXISTS "study_focus_sessions" (
    "user_id" text NOT NULL,
    "id" text NOT NULL,
    "task_id" text,
    "subject" text NOT NULL,
    "minutes" integer NOT NULL,
    "mode" text NOT NULL,
    "date" text NOT NULL,
    "started_at" timestamp with time zone NOT NULL,
    "completed_at" timestamp with time zone NOT NULL,
    CONSTRAINT "study_focus_sessions_user_id_id_pk" PRIMARY KEY("user_id","id")
  )`,
  `CREATE TABLE IF NOT EXISTS "study_mistakes" (
    "user_id" text NOT NULL,
    "id" text NOT NULL,
    "title" text NOT NULL,
    "subject" text NOT NULL,
    "reason" text NOT NULL,
    "mastery" integer DEFAULT 0 NOT NULL,
    "source" text DEFAULT '' NOT NULL,
    "question" text DEFAULT '' NOT NULL,
    "solution" text DEFAULT '' NOT NULL,
    "tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "next_review_date" text NOT NULL,
    "review_count" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone NOT NULL,
    "updated_at" timestamp with time zone NOT NULL,
    CONSTRAINT "study_mistakes_user_id_id_pk" PRIMARY KEY("user_id","id")
  )`,
  `CREATE TABLE IF NOT EXISTS "study_tasks" (
    "user_id" text NOT NULL,
    "id" text NOT NULL,
    "title" text NOT NULL,
    "subject" text NOT NULL,
    "priority" text NOT NULL,
    "kind" text NOT NULL,
    "due_date" text NOT NULL,
    "estimated_pomodoros" integer DEFAULT 2 NOT NULL,
    "completed_pomodoros" integer DEFAULT 0 NOT NULL,
    "completed" boolean DEFAULT false NOT NULL,
    "notes" text DEFAULT '' NOT NULL,
    "created_at" timestamp with time zone NOT NULL,
    "updated_at" timestamp with time zone NOT NULL,
    CONSTRAINT "study_tasks_user_id_id_pk" PRIMARY KEY("user_id","id")
  )`,
  `CREATE TABLE IF NOT EXISTS "study_user_profiles" (
    "user_id" text PRIMARY KEY NOT NULL,
    "profile" jsonb NOT NULL,
    "courses" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "reflections" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "updated_at" timestamp with time zone NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS "study_focus_sessions_user_date_idx" ON "study_focus_sessions" USING btree ("user_id","date")`,
  `CREATE INDEX IF NOT EXISTS "study_mistakes_user_review_idx" ON "study_mistakes" USING btree ("user_id","next_review_date")`,
  `CREATE INDEX IF NOT EXISTS "study_tasks_user_due_idx" ON "study_tasks" USING btree ("user_id","due_date")`,
  `ALTER TABLE "study_user_profiles" ADD COLUMN IF NOT EXISTS "study_plan" jsonb`,
  `ALTER TABLE "study_user_profiles" ADD COLUMN IF NOT EXISTS "action_plans" jsonb DEFAULT '[]'::jsonb NOT NULL`,
  `ALTER TABLE "study_user_profiles" ADD COLUMN IF NOT EXISTS "pace_plans" jsonb DEFAULT '[]'::jsonb NOT NULL`,
  `ALTER TABLE "study_user_profiles" ADD COLUMN IF NOT EXISTS "pace_records" jsonb DEFAULT '[]'::jsonb NOT NULL`,
  `ALTER TABLE "study_user_profiles" ADD COLUMN IF NOT EXISTS "exam_profile" jsonb`,
  `ALTER TABLE "study_user_profiles" ADD COLUMN IF NOT EXISTS "exam_records" jsonb DEFAULT '[]'::jsonb NOT NULL`,
];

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

export async function ensureDatabaseSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const db = getDb();
      for (const statement of SCHEMA_DDL) {
        await db.execute(sql.raw(statement));
      }
    })().catch((error) => {
      // Allow the next request to retry after a transient database failure.
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

export async function getReadyDb(): Promise<Database> {
  await ensureDatabaseSchema();
  return getDb();
}
