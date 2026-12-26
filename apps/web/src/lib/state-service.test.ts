import { describe, expect, it, vi } from "vitest";
import { createSeedState, appStateSchema } from "@study/core";
import { describeDbError, sanitizeCloudState } from "./state-service";

describe("cloud state repair", () => {
  it("skips legacy/corrupted rows instead of throwing and breaking GET /api/state", () => {
    const seed = createSeedState(new Date(2026, 11, 26, 12));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const repaired = sanitizeCloudState({
      profile: seed.profile,
      courses: seed.courses,
      reflections: seed.reflections,
      studyPlan: { ...seed.studyPlan, updatedAt: "not-a-timestamp" },
      tasks: [
        seed.tasks[0],
        { ...seed.tasks[1], dueDate: "2026/12/26", createdAt: "invalid" },
      ],
      mistakes: [{ ...seed.mistakes[0], tags: ["x".repeat(40)] }],
      sessions: [{ ...seed.sessions[0], minutes: 0 }],
      updatedAt: new Date("2026-12-26T12:00:00.000Z"),
    });
    warn.mockRestore();

    expect(() => appStateSchema.parse(repaired)).not.toThrow();
    expect(repaired.tasks).toHaveLength(1);
    expect(repaired.mistakes).toHaveLength(0);
    expect(repaired.sessions).toHaveLength(0);
    expect(repaired.studyPlan).toBeNull();
    expect(repaired.updatedAt).toBe("2026-12-26T12:00:00.000Z");
  });

  it("falls back to a valid profile without losing child rows", () => {
    const seed = createSeedState(new Date(2026, 11, 26, 12));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const repaired = sanitizeCloudState({
      profile: { studentName: "", grade: "未知" },
      courses: null,
      reflections: null,
      studyPlan: null,
      tasks: seed.tasks,
      mistakes: seed.mistakes,
      sessions: seed.sessions,
      updatedAt: "2026-12-26T12:00:00.000Z",
    });
    warn.mockRestore();

    expect(() => appStateSchema.parse(repaired)).not.toThrow();
    expect(repaired.tasks).toHaveLength(seed.tasks.length);
    expect(repaired.profile.studentName).toBeTruthy();
  });

  it("reports Postgres SQLSTATE codes for actionable 500 diagnostics", () => {
    expect(describeDbError({ code: "42P01" })).toBe("42P01");
    expect(describeDbError(new TypeError("boom"))).toBe("TypeError");
    expect(describeDbError(null)).toBe("UnknownError");
  });
});
