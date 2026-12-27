import { describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/neon-serverless";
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

  it("persists valid decomposition and pacing collections while dropping invalid items", () => {
    const seed = createFixtureState();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const actionPlan = {
      id: "plan-test-1",
      title: "数学专题拆解",
      subject: "数学",
      mode: "steady",
      budgetMinutes: 45,
      dueDate: "2026-12-26",
      steps: [
        { id: "step-1", title: "读题与梳理条件", detail: "标出已知条件", artifact: "条件清单", minutes: 15, kind: "homework", done: false },
        { id: "step-2", title: "限时作答", detail: "完成第 1–8 题", artifact: "作答记录", minutes: 30, kind: "homework", done: false },
      ],
      taskIds: [],
      createdAt: "2026-12-26T12:00:00.000Z",
      updatedAt: "2026-12-26T12:00:00.000Z",
    };
    const pacePlan = {
      id: "pace-test-1",
      name: "自定义数学配时",
      subject: "数学",
      durationMinutes: 60,
      totalScore: 100,
      targetRate: 0.8,
      sections: [
        { id: "s1", name: "选择", score: 40, minutes: 20, stopMinutes: 25 },
        { id: "s2", name: "解答", score: 60, minutes: 40, stopMinutes: 45 },
      ],
      createdAt: "2026-12-26T12:00:00.000Z",
      updatedAt: "2026-12-26T12:00:00.000Z",
    };
    const repaired = sanitizeCloudState({
      profile: seed.profile,
      courses: [],
      reflections: [],
      studyPlan: null,
      actionPlans: [actionPlan, { ...actionPlan, id: "bad", steps: [] }],
      pacePlans: [pacePlan],
      paceRecords: [],
      tasks: [],
      mistakes: [],
      sessions: [],
      updatedAt: "2026-12-26T12:00:00.000Z",
    });
    warn.mockRestore();

    expect(repaired.actionPlans).toHaveLength(1);
    expect(repaired.pacePlans).toHaveLength(1);
    expect(repaired.paceRecords).toEqual([]);
    expect(appStateSchema.safeParse(repaired).success).toBe(true);
  });

  it("persists valid exam profiles and records while skipping corrupted exam rows", () => {
    const seed = createFixtureState();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const examProfile = {
      province: "广东",
      mode: "3+1+2",
      assignmentRuleId: "national-312",
      subjects: ["语文", "数学", "英语", "物理", "化学", "生物"],
      electiveSubjects: ["物理", "化学", "生物"],
      primaryElective: "物理",
      targetTotalScore: 600,
      subjectTargets: [],
      specialLine: null,
      undergraduateLine: null,
      updatedAt: "2026-12-26T12:00:00.000Z",
    };
    const validExam = {
      id: "exam-1",
      name: "三月月考",
      date: "2026-12-20",
      type: "monthly",
      scope: "school",
      maxTotalScore: 750,
      scores: [{ subject: "数学", score: 120, maxScore: 150, rawScore: null, gradeRank: null, participants: null, reasons: [], note: "" }],
      gradeRank: 100,
      gradeParticipants: 900,
      classRank: null,
      classParticipants: null,
      cityRank: null,
      reflection: "稳定发挥",
      nextActions: [],
      isDemo: false,
      createdAt: "2026-12-20T10:00:00.000Z",
      updatedAt: "2026-12-20T10:00:00.000Z",
    };
    const badExam = { ...validExam, id: "exam-bad", gradeRank: 2000, gradeParticipants: 900 };
    const repaired = sanitizeCloudState({
      profile: seed.profile,
      courses: [],
      reflections: [],
      studyPlan: null,
      examProfile,
      examRecords: [validExam, badExam],
      tasks: [],
      mistakes: [],
      sessions: [],
      updatedAt: "2026-12-26T12:00:00.000Z",
    });
    expect(repaired.examProfile?.province).toBe("广东");
    expect(repaired.examRecords).toHaveLength(1);
    expect(repaired.examRecords[0]?.id).toBe("exam-1");

    const invalidProfile = sanitizeCloudState({
      profile: seed.profile,
      courses: [],
      reflections: [],
      studyPlan: null,
      examProfile: { ...examProfile, subjects: ["数学"] },
      examRecords: "not-an-array",
      tasks: [],
      mistakes: [],
      sessions: [],
      updatedAt: "2026-12-26T12:00:00.000Z",
    });
    warn.mockRestore();
    expect(invalidProfile.examProfile).toBeNull();
    expect(invalidProfile.examRecords).toEqual([]);
  });

  it("reports Postgres SQLSTATE codes for actionable 500 diagnostics", () => {
    expect(describeDbError({ code: "42P01" })).toBe("42P01");
    expect(describeDbError(new TypeError("boom"))).toBe("TypeError");
    expect(describeDbError(null)).toBe("UnknownError");
  });

  it("never references study_tasks in the mistakes ORDER BY clause", async () => {
    const captured: string[] = [];
    const db = drizzle.mock();
    const session = (db as unknown as { session: { prepareQuery: unknown } }).session;
    session.prepareQuery = (query: { sql: string }) => {
      captured.push(query.sql);
      const prepared = { execute: async () => [] };
      return Object.assign(prepared, { setToken: () => prepared });
    };
    vi.resetModules();
    vi.doMock("@/db/client", () => ({ getReadyDb: async () => db }));
    try {
      const { loadUserState } = await import("./state-service");
      await loadUserState("user_fixture");
    } finally {
      vi.doUnmock("@/db/client");
      vi.resetModules();
    }

    const mistakeQuery = captured.find((sql) => sql.includes('from "study_mistakes"'));
    expect(mistakeQuery).toBeDefined();
    expect(mistakeQuery).toContain('"study_mistakes"."id" asc');
    expect(mistakeQuery).not.toContain('"study_tasks"');
  });
});
