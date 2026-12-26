import { describe, expect, it } from "vitest";
import { updateTaskSchema } from "@study/core";
import { GET as healthGet } from "@/app/api/health/route";
import { PUT as statePut } from "@/app/api/state/route";
import { POST as tasksPost } from "@/app/api/tasks/route";

describe("API security boundaries (unconfigured environment)", () => {
  it("health endpoint reports local mode honestly without leaking env values", async () => {
    const response = healthGet();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.cloudConfigured).toBeUndefined();
  });

  it("rejects unauthenticated state writes before touching the database", async () => {
    const request = new Request("http://localhost/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: 1 }),
    });
    const response = await statePut(request);
    expect(response.status).toBe(401);
  });

  it("rejects unauthenticated task creation", async () => {
    const request = new Request("http://localhost/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "测试任务", subject: "数学", dueDate: "2026-12-26" }),
    });
    const response = await tasksPost(request);
    expect(response.status).toBe(401);
  });
});

describe("Zod strict input validation", () => {
  it("rejects invalid priority and empty patch updates", () => {
    expect(updateTaskSchema.safeParse({ priority: "urgent" }).success).toBe(false);
    expect(updateTaskSchema.safeParse({}).success).toBe(false);
    expect(updateTaskSchema.safeParse({ estimatedPomodoros: 0 }).success).toBe(false);
  });
});
