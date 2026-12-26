import { describe, expect, it, vi } from "vitest";
import { appStateSchema, createEmptyState, type AppState } from "@study/core";
import { describeDbError, sanitizeCloudState } from "./state-service";

/** Deterministic unit-test fixture (not shipped as app data). */
function createFixtureState(): AppState {
  const stamp = "2026-12-26T12:00:00.000Z";
  return appStateSchema.parse({
    ...createEmptyState(new Date(stamp)),
    tasks: [
      { id: "task-1", title: "Fixture task 1", subject: "数学", priority: "high", kind: "review", dueDate: "2026-12-26", estimatedPomodoros: 2, completedPomodoros: 0, completed: false, notes: "", createdAt: stamp, updatedAt: stamp },
      { id: "task-2", title: "Fixture task 2", subject: "英语", priority: "low", kind: "homework", dueDate: "2026-12-26", estimatedPomodoros: 1, completedPomodoros: 0, completed: false, notes: "", createdAt: stamp, updatedAt: stamp },
    ],
    mistakes: [
      { id: "mis-1", title: "Fixture mistake", subject: "数学", reason: "concept", mastery: 0, source: "", question: "", solution: "", tags: ["fixture"], nextReviewDate: "2026-12-26", reviewCount: 0, createdAt: stamp, updatedAt: stamp },
    ],
    sessions: [
      { id: "session-1", taskId: null, subject: "数学", minutes: 25, mode: "pomodoro", date: "2026-12-26", startedAt: stamp, completedAt: stamp },
    ],
    courses: [{ id: "course-1-p1", dayOfWeek: 1, periodId: "p1", title: "数学" }],
    reflections: [{ date: "2026-12-26", content: "Fixture reflection" }],
    studyPlan: {
      subjects: [{ subject: "数学", currentScore: 80, targetScore: 120 }],
      weeklyMinutes: 300,
      strategy: "steady",
      lastAppliedWeek: null,
      updatedAt: stamp,
    },
  });
}

describe("cloud state repair", () => {
  it("skips legacy/corrupted rows instead of throwing and breaking GET /api/state", () => {
    const seed = createFixtureState();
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
    const seed = createFixtureState();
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
