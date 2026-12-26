import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyState } from "@study/core";

const getRequestIdentity = vi.fn();
const loadUserState = vi.fn();
const saveUserState = vi.fn();

vi.mock("@/lib/auth-context", () => ({
  getRequestIdentity: () => getRequestIdentity(),
}));

vi.mock("@/lib/state-service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./state-service")>();
  return {
    ...actual,
    loadUserState: (userId: string) => loadUserState(userId),
    saveUserState: (userId: string, state: unknown) => saveUserState(userId, state),
  };
});

import { GET as stateGet, PUT as statePut } from "@/app/api/state/route";
import { PATCH as taskPatch, DELETE as taskDelete } from "@/app/api/tasks/[id]/route";

describe("API boundary regression tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getRequestIdentity.mockResolvedValue({ userId: "user-1", clerkEnabled: true, cloudEnabled: true });
  });

  it("sets no-store on the unauthenticated state GET response", async () => {
    getRequestIdentity.mockResolvedValue({ userId: null, clerkEnabled: true, cloudEnabled: false });
    const response = await stateGet();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("sets no-store on an authenticated cloud GET response", async () => {
    loadUserState.mockResolvedValue(createEmptyState(new Date(2026, 11, 26, 12)));
    const response = await stateGet();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("rejects oversized raw bodies before JSON parsing", async () => {
    const request = new Request("http://localhost/api/state", {
      method: "PUT",
      body: " ".repeat(2_100_000),
    });
    const response = await statePut(request);
    expect(response.status).toBe(413);
    expect(saveUserState).not.toHaveBeenCalled();
  });

  it("rejects oversized chunked PUT bodies even without Content-Length", async () => {
    const state = createEmptyState(new Date(2026, 11, 26, 12));
    state.profile.motto = "测".repeat(2_100_000);
    const request = new Request("http://localhost/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state),
    });
    expect(request.headers.get("content-length")).toBeNull();
    const response = await statePut(request);
    expect(response.status).toBe(413);
    expect(saveUserState).not.toHaveBeenCalled();
  });

  it("reports a 409 conflict when the cloud snapshot is newer than the submitted state", async () => {
    const state = createEmptyState(new Date(2026, 11, 26, 12));
    const newer = { ...state, updatedAt: "2026-12-27T10:00:00.000Z" };
    saveUserState.mockResolvedValue(newer);
    const request = new Request("http://localhost/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state),
    });
    const response = await statePut(request);
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body.code).toBe("CONFLICT");
    expect(body.state.updatedAt).toBe(newer.updatedAt);
  });

  it("includes a safe SQLSTATE detail on database errors", async () => {
    loadUserState.mockRejectedValue({ code: "42P01", message: "relation does not exist" });
    const response = await stateGet();
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ code: "DATABASE_ERROR", detail: "42P01" });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("uses the same 401/503 auth semantics for task detail routes", async () => {
    const context = { params: Promise.resolve({ id: "task-1" }) };
    getRequestIdentity.mockResolvedValue({ userId: null, clerkEnabled: true, cloudEnabled: false });
    expect((await taskPatch(new Request("http://localhost/api/tasks/task-1", { method: "PATCH", body: "{}" }), context)).status).toBe(401);
    expect((await taskDelete(new Request("http://localhost/api/tasks/task-1", { method: "DELETE" }), context)).status).toBe(401);

    getRequestIdentity.mockResolvedValue({ userId: "user-1", clerkEnabled: true, cloudEnabled: false });
    expect((await taskPatch(new Request("http://localhost/api/tasks/task-1", { method: "PATCH", body: "{}" }), context)).status).toBe(503);
    expect((await taskDelete(new Request("http://localhost/api/tasks/task-1", { method: "DELETE" }), context)).status).toBe(503);
  });
});
