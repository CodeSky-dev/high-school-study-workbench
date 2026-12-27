import { describe, expect, it, vi } from "vitest";
import {
  addDaysKey,
  appStateSchema,
  buildWeeklyPlan,
  computeNextReview,
  createEmptyState,
  daysBetween,
  formatTimer,
  getDueMistakes,
  getHeatmapWeeks,
  isNewerIso,
  sortTasks,
  getStreakDays,
  HYDRATION_ANCHOR,
  isDateKey,
  stripDemoData,
  StudyStore,
  toDateKey,
  type AppState,
  type StorageLike,
} from "./index";

/** Minimal deterministic fixtures used only by unit tests (never shipped as app data). */
function createFixtureState(referenceDate: Date = new Date(2026, 11, 26, 12)): AppState {
  const stamp = referenceDate.toISOString();
  const todayKey = toDateKey(referenceDate);
  return appStateSchema.parse({
    ...createEmptyState(referenceDate),
    tasks: [
      { id: "task-fixture-1", title: "Fixture task", subject: "数学", priority: "high", kind: "review", dueDate: todayKey, estimatedPomodoros: 2, completedPomodoros: 0, completed: false, notes: "", createdAt: stamp, updatedAt: stamp },
      { id: "task-fixture-2", title: "Fixture task low", subject: "英语", priority: "low", kind: "homework", dueDate: todayKey, estimatedPomodoros: 1, completedPomodoros: 0, completed: false, notes: "", createdAt: stamp, updatedAt: stamp },
    ],
    mistakes: [
      { id: "mis-fixture-1", title: "Fixture mistake 1", subject: "数学", reason: "concept", mastery: 0, source: "", question: "", solution: "", tags: [], nextReviewDate: todayKey, reviewCount: 0, createdAt: stamp, updatedAt: stamp },
      { id: "mis-fixture-2", title: "Fixture mistake 2", subject: "物理", reason: "method", mastery: 1, source: "", question: "", solution: "", tags: [], nextReviewDate: todayKey, reviewCount: 0, createdAt: stamp, updatedAt: stamp },
      { id: "mis-fixture-3", title: "Fixture mistake 3", subject: "化学", reason: "memory", mastery: 2, source: "", question: "", solution: "", tags: [], nextReviewDate: todayKey, reviewCount: 0, createdAt: stamp, updatedAt: stamp },
    ],
    sessions: [
      { id: "session-fixture-1", taskId: null, subject: "数学", minutes: 25, mode: "pomodoro", date: todayKey, startedAt: stamp, completedAt: stamp },
      { id: "session-fixture-2", taskId: null, subject: "英语", minutes: 25, mode: "pomodoro", date: addDaysKey(todayKey, -1), startedAt: stamp, completedAt: stamp },
    ],
    courses: [{ id: "course-1-p1", dayOfWeek: 1, periodId: "p1", title: "数学" }],
    reflections: [{ date: todayKey, content: "Fixture reflection" }],
    studyPlan: {
      subjects: [{ subject: "数学", currentScore: 80, targetScore: 120 }],
      weeklyMinutes: 300,
      strategy: "steady",
      lastAppliedWeek: null,
      updatedAt: stamp,
    },
    updatedAt: stamp,
  });
}

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe("date helpers", () => {
  it("validates real calendar dates and computes differences", () => {
    expect(isDateKey("2026-02-28")).toBe(true);
    expect(isDateKey("2026-02-31")).toBe(false);
    expect(isDateKey("2026/02/01")).toBe(false);
    expect(daysBetween("2026-01-01", "2026-01-11")).toBe(10);
    expect(addDaysKey("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("formats timer and local date keys", () => {
    expect(formatTimer(65)).toBe("01:05");
    expect(formatTimer(1500)).toBe("25:00");
    expect(toDateKey(new Date(2026, 4, 9, 1, 0))).toBe("2026-05-09");
  });
});

describe("spaced repetition & analytics", () => {
  it("schedules review dates according to rating", () => {
    const from = new Date(2026, 11, 26, 9, 0);
    const again = computeNextReview({ mastery: 3, reviewCount: 4 }, "again", from);
    expect(again.mastery).toBe(0);
    expect(again.nextReviewDate).toBe("2026-12-27");

    const easy = computeNextReview({ mastery: 1, reviewCount: 1 }, "easy", from);
    expect(easy.mastery).toBe(2);
    expect(easy.days).toBe(7);
    expect(easy.reviewCount).toBe(2);
  });

  it("sorts uncompleted tasks by priority before due date", () => {
    const state = createFixtureState(new Date(2026, 11, 26, 12));
    const sorted = sortTasks(state.tasks.filter((t) => !t.completed), "2026-12-26");
    expect(sorted[0]?.priority).toBe("high");
  });

  it("computes streaks, due reviews and heatmap from fixture state", () => {
    const ref = new Date(2026, 11, 26, 12, 0);
    const state = createFixtureState(ref);
    expect(appStateSchema.safeParse(state).success).toBe(true);
    const todayKey = toDateKey(ref);
    expect(getStreakDays(state.sessions, todayKey)).toBeGreaterThanOrEqual(1);
    expect(getDueMistakes(state.mistakes, todayKey).length).toBeGreaterThanOrEqual(3);
    const weeks = getHeatmapWeeks(state, todayKey, 4);
    expect(weeks).toHaveLength(4);
    expect(weeks[0]).toHaveLength(7);
  });
});

describe("weekly goal planning", () => {
  const plan = {
    subjects: [
      { subject: "数学" as const, currentScore: 80, targetScore: 120 },
      { subject: "英语" as const, currentScore: 105, targetScore: 120 },
      { subject: "物理" as const, currentScore: 70, targetScore: 80 },
    ],
    weeklyMinutes: 300,
    strategy: "steady" as const,
    lastAppliedWeek: null,
    updatedAt: "2026-12-26T12:00:00.000Z",
  };

  it("allocates the exact weekly time toward larger score gaps", () => {
    const weekly = buildWeeklyPlan(plan, "2027-02-06", new Date(2026, 11, 26, 12));
    expect(weekly.totalPomodoros).toBe(12);
    expect(weekly.totalMinutes).toBe(300);
    expect(weekly.weeksLeft).toBe(6);
    expect(weekly.subjects[0]?.subject).toBe("数学");
    expect(weekly.subjects[0]?.pomodoros).toBeGreaterThan(weekly.subjects[1]?.pomodoros ?? 0);
  });

  it("applies a week idempotently while preserving completed tasks", () => {
    const store = new StudyStore({ storage: memoryStorage(), channel: null, initialState: createEmptyState(new Date(2026, 11, 26, 12)) });
    const created = store.applyWeeklyPlan(plan, new Date(2026, 11, 26, 12));
    const generated = store.getSnapshot().tasks.filter((task) => task.id.startsWith("week-plan-2026-12-21-"));
    expect(created).toBe(generated.length);
    store.toggleTask(generated[0]!.id);
    expect(store.applyWeeklyPlan(plan, new Date(2026, 11, 27, 12))).toBe(0);
    expect(store.getSnapshot().tasks.filter((task) => task.id.startsWith("week-plan-2026-12-21-"))).toHaveLength(generated.length);
    expect(store.getSnapshot().tasks.find((task) => task.id === generated[0]!.id)?.completed).toBe(true);
  });

  it("migrates older saved states without a study plan", () => {
    const state = createEmptyState(new Date(2026, 11, 26, 12)) as unknown as Record<string, unknown>;
    delete state.studyPlan;
    const parsed = appStateSchema.parse(state);
    expect(parsed.studyPlan).toBeNull();
  });
});

describe("StudyStore domain actions and persistence", () => {
  it("supports CRUD, focus session logging and export/import round-trip", () => {
    const storage = memoryStorage();
    const store = new StudyStore({ storage, channel: null, initialState: createEmptyState(new Date(2026, 11, 26, 12)) });
    const created = store.addTask({ title: "整理圆锥曲线二级结论", subject: "数学", dueDate: "2026-12-26", priority: "high", kind: "review", estimatedPomodoros: 2 });
    expect(store.getSnapshot().tasks[0]?.id).toBe(created.id);

    store.toggleTask(created.id);
    expect(store.getSnapshot().tasks.find((t) => t.id === created.id)?.completed).toBe(true);

    store.updateTask(created.id, { title: "圆锥曲线焦点三角形错题重做" });
    expect(store.getSnapshot().tasks.find((t) => t.id === created.id)?.title).toContain("焦点三角形");

    store.logFocusSession({ taskId: created.id, subject: "数学", minutes: 45, mode: "long" });
    const updated = store.getSnapshot();
    expect(updated.sessions.some((s) => s.minutes === 45 && s.taskId === created.id)).toBe(true);

    const mis = store.addMistake({ title: "椭圆离心率范围忽略几何限制", subject: "数学", reason: "concept" });
    store.reviewMistake(mis.id, "good", new Date(2026, 11, 26, 20));
    expect(store.getSnapshot().mistakes.find((m) => m.id === mis.id)?.mastery).toBe(1);

    const exported = store.exportJson();
    const storage2 = memoryStorage();
    const store2 = new StudyStore({ storage: storage2, channel: null, initialState: createEmptyLike() });
    store2.importJson(exported);
    expect(store2.getSnapshot().tasks.some((t) => t.title === "圆锥曲线焦点三角形错题重做")).toBe(true);
    expect(store2.getSnapshot().tasks.some((t) => t.id === created.id)).toBe(true);
  });

  it("rejects malformed tasks and corrupted imports", () => {
    const store = new StudyStore({ storage: memoryStorage(), channel: null, initialState: createEmptyState() });
    expect(() => store.addTask({ title: "   ", subject: "数学", dueDate: "2026-12-26" })).toThrow();
    expect(() => store.importJson('{"version":99}')).toThrow(/格式不正确/);
  });

  it("notifies subscribers on commits", () => {
    const store = new StudyStore({ storage: memoryStorage(), channel: null, initialState: createEmptyState() });
    let calls = 0;
    const unsubscribe = store.subscribe(() => {
      calls += 1;
    });
    store.updateProfile({ dailyFocusGoalMinutes: 200 });
    expect(calls).toBe(1);
    unsubscribe();
    store.updateProfile({ dailyFocusGoalMinutes: 220 });
    expect(calls).toBe(1);
  });
});

function createEmptyLike() {
  return createEmptyState(new Date(2026, 11, 26, 12));
}

describe("regression fixes", () => {
  it("strips legacy demo records while keeping user-created data", () => {
    const stamp = "2026-12-26T12:00:00.000Z";
    const legacy = appStateSchema.parse({
      ...createEmptyState(new Date(stamp)),
      profile: { ...createEmptyState().profile, studentName: "林同学", examName: "期末联考", targetUniversity: "南方科技大学" },
      tasks: [
        { id: "task-001", title: "导数含参单调性错题重做（12 题）", subject: "数学", priority: "high", kind: "mistake", dueDate: "2026-12-26", estimatedPomodoros: 3, completedPomodoros: 1, completed: false, notes: "", createdAt: stamp, updatedAt: stamp },
        { id: "task-user-1", title: "用户自建任务", subject: "数学", priority: "high", kind: "homework", dueDate: "2026-12-26", estimatedPomodoros: 2, completedPomodoros: 0, completed: false, notes: "", createdAt: stamp, updatedAt: stamp },
      ],
      mistakes: [
        { id: "mis-001", title: "已知单调性求参数范围：漏掉端点与二阶导符号讨论", subject: "数学", reason: "concept", mastery: 1, source: "", question: "", solution: "", tags: ["导数"], nextReviewDate: "2026-12-26", reviewCount: 2, createdAt: stamp, updatedAt: stamp },
      ],
      sessions: [
        { id: "session-001", taskId: null, subject: "数学", minutes: 25, mode: "pomodoro", date: "2026-12-26", startedAt: stamp, completedAt: stamp },
      ],
      courses: [
        { id: "course-1-p1", dayOfWeek: 1, periodId: "p1", title: "语文" },
        { id: "course-1-p2", dayOfWeek: 1, periodId: "p2", title: "用户自定义课程" },
      ],
      reflections: [
        { date: "2026-12-26", content: "今天早读状态不错，晚自习先把导数错题清零。" },
        { date: "2026-12-26", content: "用户自己的复盘" },
      ],
      studyPlan: {
        subjects: [
          { subject: "数学", currentScore: 92, targetScore: 120 },
          { subject: "物理", currentScore: 68, targetScore: 85 },
          { subject: "英语", currentScore: 108, targetScore: 120 },
        ],
        weeklyMinutes: 300,
        strategy: "steady",
        lastAppliedWeek: null,
        updatedAt: stamp,
      },
    });

    const { state: cleaned, removed } = stripDemoData(legacy);
    expect(removed).toBe(true);
    expect(cleaned.profile.studentName).toBe("未设置");
    expect(cleaned.tasks.map((t) => t.id)).toEqual(["task-user-1"]);
    expect(cleaned.mistakes).toHaveLength(0);
    expect(cleaned.sessions).toHaveLength(0);
    expect(cleaned.courses.map((c) => c.title)).toEqual(["用户自定义课程"]);
    expect(cleaned.reflections.map((r) => r.content)).toEqual(["用户自己的复盘"]);
    expect(cleaned.studyPlan).toBeNull();
    expect(stripDemoData(cleaned).removed).toBe(false);
  });

  it("keeps user-created course cells that coincide with the legacy timetable", () => {
    const stamp = "2026-12-26T12:00:00.000Z";
    const state = appStateSchema.parse({
      ...createEmptyState(new Date(stamp)),
      courses: [
        { id: "course-1-p1", dayOfWeek: 1, periodId: "p1", title: "语文" },
        { id: "course-2-e1", dayOfWeek: 2, periodId: "e1", title: "晚自习" },
      ],
      reflections: [{ date: "2026-12-26", content: "今天早读状态不错，晚自习先把导数错题清零。" }],
    });

    const { state: cleaned, removed } = stripDemoData(state);
    expect(removed).toBe(false);
    expect(cleaned.courses).toHaveLength(2);
    expect(cleaned.reflections).toHaveLength(1);
  });

  it("sorts tasks with a consistent comparator when priority, due date and createdAt tie", () => {
    const ref = new Date(2026, 11, 26, 12);
    const base = createFixtureState(ref).tasks[0]!;
    const a = { ...base, id: "task-a", priority: "high" as const, dueDate: "2026-12-26", completed: false, createdAt: "2026-12-20T10:00:00.000Z" };
    const b = { ...base, id: "task-b", priority: "high" as const, dueDate: "2026-12-26", completed: false, createdAt: "2026-12-20T10:00:00.000Z" };
    const c = { ...base, id: "task-c", priority: "high" as const, dueDate: "2026-12-26", completed: false, createdAt: "2026-12-20T10:00:00.000Z" };
    expect(sortTasks([a, b, c], "2026-12-26").map((t) => t.id)).toEqual(["task-a", "task-b", "task-c"]);
    expect(sortTasks([c, a, b], "2026-12-26").map((t) => t.id)).toEqual(["task-a", "task-b", "task-c"]);
  });

  it("validates 4-digit date keys for years below 100", () => {
    expect(isDateKey("0026-02-28")).toBe(true);
    expect(isDateKey("0026-02-29")).toBe(false);
  });

  it("compares ISO timestamps numerically and preserves remote updatedAt", () => {
    expect(isNewerIso("2026-12-26T12:00:00+08:00", "2026-12-26T03:00:00.000Z")).toBe(true);
    expect(isNewerIso("2026-12-26T10:00:00.500Z", "2026-12-26T10:00:00.000Z")).toBe(true);
    expect(isNewerIso("2026-12-26T10:00:00.000Z", "2026-12-26T10:00:00.500Z")).toBe(false);

    const store = new StudyStore({ storage: memoryStorage(), channel: null, initialState: createEmptyState(new Date(2026, 11, 26, 12)) });
    const remote = createEmptyLike();
    remote.updatedAt = "2026-12-27T08:00:00.000Z";
    expect(store.applyRemoteState(remote)).toBe(true);
    expect(store.getSnapshot().updatedAt).toBe("2026-12-27T08:00:00.000Z");
    expect(store.applyRemoteState(remote)).toBe(false);
    store.addTask({ title: "时钟回拨后仍能继续同步", dueDate: "2026-12-27" });
    expect(isNewerIso(store.getSnapshot().updatedAt, remote.updatedAt)).toBe(true);
  });

  it("rejects unparseable timestamps before they reach persistence", () => {
    const state = createFixtureState(new Date(2026, 11, 26, 12)) as unknown as Record<string, unknown>;
    const tasks = state.tasks as Record<string, unknown>[];
    tasks[0]!.createdAt = "not-a-real-timestamp";
    expect(appStateSchema.safeParse(state).success).toBe(false);
  });

  it("validates store mutations instead of corrupting state or throwing unexpectedly", () => {
    const store = new StudyStore({ storage: memoryStorage(), channel: null, initialState: createEmptyState(new Date(2026, 11, 26, 12)) });
    expect(() => store.upsertCourse(8, "p1", "数学")).toThrow();
    expect(() => store.updateProfile({ dailyFocusGoalMinutes: -10 })).toThrow();
    expect(() => store.saveReflection("not-a-date", "内容")).toThrow();
    expect(() => store.importJson("{bad json")).toThrow(/格式不正确/);

    store.upsertCourse(1, "p1", "  数学周测  ");
    expect(store.getSnapshot().courses.find((c) => c.dayOfWeek === 1 && c.periodId === "p1")?.title).toBe("数学周测");
    store.saveReflection("2026-12-26", "  今日总结  ");
    expect(store.getSnapshot().reflections.find((r) => r.date === "2026-12-26")?.content).toBe("今日总结");
    expect(() => store.logFocusSession({ subject: "数学", minutes: 25, startedAt: "invalid-start-time" })).toThrow();
    store.logFocusSession({ subject: "数学", minutes: 25, startedAt: "2999-01-01T00:00:00.000Z" });
    expect(store.getSnapshot().sessions.at(-1)?.startedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("ignores stale cross-tab broadcasts and storage events", () => {
    const originalWindow = (globalThis as { window?: unknown }).window;
    const listeners = new Set<(event: MessageEvent) => void>();
    const fakeChannel = {
      addEventListener: (_type: string, cb: (event: MessageEvent) => void) => listeners.add(cb),
      removeEventListener: (_type: string, cb: (event: MessageEvent) => void) => listeners.delete(cb),
      postMessage: () => {},
      close: () => {},
    } as unknown as BroadcastChannel;
    (globalThis as { window?: unknown }).window = {
      addEventListener: () => {},
      removeEventListener: () => {},
    };

    try {
      const newer = createEmptyLike();
      newer.updatedAt = "2026-12-27T12:00:00.000Z";
      const older = createEmptyLike();
      older.updatedAt = "2026-12-26T08:00:00.000Z";

      const store = new StudyStore({
        storage: memoryStorage(),
        channel: fakeChannel,
        initialState: newer,
      });
      let emits = 0;
      const unsubscribe = store.subscribe(() => {
        emits += 1;
      });

      for (const handler of listeners) {
        handler({ data: { type: "state", source: "other-tab", state: older } } as MessageEvent);
      }
      expect(store.getSnapshot().updatedAt).toBe(newer.updatedAt);
      expect(emits).toBe(0);

      const freshest = { ...older, updatedAt: "2026-12-27T13:00:00.000Z" };
      for (const handler of listeners) {
        handler({ data: { type: "state", source: "other-tab", state: freshest } } as MessageEvent);
      }
      expect(store.getSnapshot().updatedAt).toBe(freshest.updatedAt);
      expect(emits).toBe(1);
      unsubscribe();
    } finally {
      if (originalWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it("uses a fixed local-time hydration snapshot without replacing live state", () => {
    const anchor = createEmptyState(HYDRATION_ANCHOR);
    const live = createEmptyState(new Date(2026, 11, 26, 12));
    const store = new StudyStore({
      storage: memoryStorage(),
      channel: null,
      initialState: live,
      serverSnapshot: anchor,
    });

    expect(store.getServerSnapshot()).toEqual(anchor);
    expect(store.getSnapshot()).toEqual(live);
    expect(anchor.profile.examDate).toBe(addDaysKey(toDateKey(HYDRATION_ANCHOR), 100));
    expect(HYDRATION_ANCHOR.getHours()).toBe(12);
    expect(HYDRATION_ANCHOR.getMinutes()).toBe(0);
    expect(HYDRATION_ANCHOR.getDay()).toBe(4);
  });

  it("restores exact task and mistake snapshots for undo without duplicating ids", () => {
    const base = createEmptyState(new Date(2026, 11, 26, 12));
    const store = new StudyStore({ storage: memoryStorage(), channel: null, initialState: base });
    const task = store.addTask({ title: "导数错题重做", dueDate: "2026-12-26", estimatedPomodoros: 3 });
    store.toggleTask(task.id);
    store.logFocusSession({ taskId: task.id, subject: "数学", minutes: 25, mode: "pomodoro" });
    const completedSnapshot = store.getSnapshot().tasks.find((item) => item.id === task.id)!;

    store.deleteTask(task.id);
    expect(store.getSnapshot().tasks).toHaveLength(0);
    store.restoreTask(completedSnapshot);
    store.restoreTask(completedSnapshot);
    expect(store.getSnapshot().tasks).toHaveLength(1);
    expect(store.getSnapshot().tasks[0]).toEqual(completedSnapshot);

    const mistake = store.addMistake({ title: "电磁感应方向判断", subject: "物理" });
    const beforeReview = store.getSnapshot().mistakes.find((item) => item.id === mistake.id)!;
    store.reviewMistake(mistake.id, "easy", new Date(2026, 11, 26, 12));
    expect(store.getSnapshot().mistakes[0]?.reviewCount).toBe(1);
    store.restoreMistake(beforeReview);
    expect(store.getSnapshot().mistakes[0]).toEqual(beforeReview);
    store.deleteMistake(mistake.id);
    store.restoreMistake(beforeReview);
    expect(store.getSnapshot().mistakes).toEqual([beforeReview]);
  });

  it("keeps item timestamps monotonic when the system clock moves backwards", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2020-01-01T00:00:00.000Z"));
      const base = createEmptyState(new Date(2026, 11, 26, 12));
      base.updatedAt = "2026-12-27T10:00:00.000Z";
      const store = new StudyStore({ storage: memoryStorage(), channel: null, initialState: base });
      const created = store.addTask({ title: "回拨时钟下新建任务", dueDate: "2026-12-27" });
      expect(created.createdAt).toBe("2026-12-27T10:00:00.001Z");
      expect(store.getSnapshot().updatedAt).toBe(created.updatedAt);
    } finally {
      vi.useRealTimers();
    }
  });
});
