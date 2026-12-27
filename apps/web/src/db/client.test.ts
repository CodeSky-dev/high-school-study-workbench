import { beforeEach, describe, expect, it, vi } from "vitest";

const execute = vi.fn();
const Pool = vi.fn(() => ({}));

vi.mock("@neondatabase/serverless", () => ({
  Pool: class {
    constructor() {
      Pool();
    }
  },
  neonConfig: {},
}));

vi.mock("drizzle-orm/neon-serverless", () => ({
  drizzle: () => ({
    execute: (query: unknown) => execute(query),
  }),
}));

function statementText(query: unknown): string {
  const chunks = (query as { queryChunks: { value: string | string[] }[] }).queryChunks;
  return chunks.map((chunk) => (Array.isArray(chunk.value) ? chunk.value.join("") : chunk.value)).join("");
}

async function loadClient() {
  vi.resetModules();
  return import("./client");
}

describe("database schema bootstrap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    execute.mockResolvedValue({});
    process.env.DATABASE_URL = "postgresql://user:pass@example.neon.tech/neondb";
  });

  it("creates all tables and indexes idempotently once per instance", async () => {
    const { getReadyDb } = await loadClient();
    await Promise.all([getReadyDb(), getReadyDb(), getReadyDb()]);

    expect(execute).toHaveBeenCalledTimes(13);
    const statements = execute.mock.calls.map(([query]) => statementText(query));
    expect(statements.every((text) => /IF NOT EXISTS/.test(text))).toBe(true);
    expect(statements.some((text) => text.includes('"study_user_profiles"'))).toBe(true);
    expect(statements.some((text) => text.includes('"study_plan"'))).toBe(true);
    expect(statements.some((text) => text.includes('"action_plans"'))).toBe(true);
    expect(statements.some((text) => text.includes('"pace_plans"'))).toBe(true);
    expect(statements.some((text) => text.includes('"pace_records"'))).toBe(true);
    expect(statements.some((text) => text.includes('"exam_profile"'))).toBe(true);
    expect(statements.some((text) => text.includes('"exam_records"'))).toBe(true);
  });

  it("retries schema bootstrap after a transient failure", async () => {
    execute.mockRejectedValueOnce(Object.assign(new Error("connection reset"), { code: "08006" }));
    const { ensureDatabaseSchema } = await loadClient();

    await expect(ensureDatabaseSchema()).rejects.toThrow("connection reset");
    await expect(ensureDatabaseSchema()).resolves.toBeUndefined();
    expect(execute).toHaveBeenCalledTimes(14);
  });
});
