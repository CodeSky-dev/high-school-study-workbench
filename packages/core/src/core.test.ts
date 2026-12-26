import { describe, expect, it } from "vitest";
import {
  addDaysKey,
  appStateSchema,
  computeNextReview,
  createSeedState,
  daysBetween,
  formatTimer,
  getDueMistakes,
  getHeatmapWeeks,
  sortTasks,
  getStreakDays,
  isDateKey,
  StudyStore,
  toDateKey,
  type StorageLike,
} from "./index";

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
    const state = createSeedState(new Date(2026, 11, 26, 12));
    const sorted = sortTasks(state.tasks.filter((t) => !t.completed), "2026-12-26");
    expect(sorted[0]?.priority).toBe("high");
  });

  it("computes streaks, due reviews and heatmap from seeded state", () => {
    const ref = new Date(2026, 11, 26, 12, 0);
    const state = createSeedState(ref);
    expect(appStateSchema.safeParse(state).success).toBe(true);
    const todayKey = toDateKey(ref);
    expect(getStreakDays(state.sessions, todayKey)).toBeGreaterThanOrEqual(1);
    expect(getDueMistakes(state.mistakes, todayKey).length).toBeGreaterThanOrEqual(3);
    const weeks = getHeatmapWeeks(state, todayKey, 4);
    expect(weeks).toHaveLength(4);
    expect(weeks[0]).toHaveLength(7);
  });
});

describe("StudyStore domain actions and persistence", () => {
  it("supports CRUD, focus session logging and export/import round-trip", () => {
    const storage = memoryStorage();
    const store = new StudyStore({ storage, channel: null, initialState: createSeedState(new Date(2026, 11, 26, 12)) });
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
    const store = new StudyStore({ storage: memoryStorage(), channel: null, initialState: createSeedState() });
    expect(() => store.addTask({ title: "   ", subject: "数学", dueDate: "2026-12-26" })).toThrow();
    expect(() => store.importJson('{"version":99}')).toThrow(/格式不正确/);
  });

  it("notifies subscribers on commits", () => {
    const store = new StudyStore({ storage: memoryStorage(), channel: null, initialState: createSeedState() });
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
  const seed = createSeedState(new Date(2026, 11, 26, 12));
  return { ...seed, tasks: [], sessions: [], mistakes: [] };
}
