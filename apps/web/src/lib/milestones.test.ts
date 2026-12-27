import { describe, expect, it } from "vitest";
import { createDemoExamRecords, createEmptyState, examRecordSchema, type AppState } from "@study/core";
import { evaluateMilestones, MILESTONE_DEFINITIONS } from "./milestones";
import { inferSubjectFromText } from "./quick-capture";

function populatedState(): AppState {
  const base = createEmptyState(new Date(2026, 11, 26, 12));
  return {
    ...base,
    tasks: Array.from({ length: 10 }, (_, index) => ({
      id: `t-${index}`,
      title: `任务 ${index}`,
      subject: "数学",
      priority: "medium" as const,
      kind: "homework" as const,
      dueDate: "2026-12-26",
      estimatedPomodoros: 2,
      completedPomodoros: 2,
      completed: index < 10,
      notes: "",
      createdAt: "2026-12-26T08:00:00.000Z",
      updatedAt: "2026-12-26T09:00:00.000Z",
    })),
    sessions: ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"].map((date, index) => ({
      id: `s-${index}`,
      taskId: null,
      subject: "数学" as const,
      minutes: 60,
      mode: "pomodoro" as const,
      date,
      startedAt: `${date}T08:00:00.000Z`,
      completedAt: `${date}T09:00:00.000Z`,
    })),
    mistakes: [{
      id: "m-1",
      title: "错题",
      subject: "物理",
      reason: "concept",
      mastery: 1,
      source: "",
      question: "",
      solution: "",
      tags: [],
      nextReviewDate: "2026-12-28",
      reviewCount: 1,
      createdAt: "2026-12-26T08:00:00.000Z",
      updatedAt: "2026-12-26T09:00:00.000Z",
    }],
  };
}

describe("evaluateMilestones", () => {
  it("returns locked milestones on an empty workspace without NaN percentages", () => {
    const result = evaluateMilestones(createEmptyState(new Date(2026, 11, 26)), [], new Date(2026, 11, 26));
    expect(result).toHaveLength(MILESTONE_DEFINITIONS.length);
    expect(result.every((item) => !item.earned && Number.isFinite(item.progressPercent))).toBe(true);
  });

  it("evaluates study milestones from real data and preserves previously unlocked stamps", () => {
    const state = populatedState();
    state.profile.dailyFocusGoalMinutes = 60;
    const result = evaluateMilestones(state, ["secret-bookmark"], new Date(2026, 11, 26, 12));
    const earnedIds = result.filter((item) => item.earned).map((item) => item.id);
    expect(earnedIds).toEqual(expect.arrayContaining([
      "first-task", "first-focus", "goal-reached", "first-review", "week-streak", "ten-tasks", "secret-bookmark",
    ]));
    expect(result.find((item) => item.id === "fifty-sessions")?.earned).toBe(false);

    const afterDelete = evaluateMilestones(createEmptyState(), result.filter((m) => m.earned).map((m) => m.id));
    expect(afterDelete.filter((item) => item.earned)).toHaveLength(earnedIds.length);
  });
});

describe("成绩跟踪学习印记", () => {
  it("只统计真实考试成绩，演示数据不会解锁印记", () => {
    const base = createEmptyState(new Date(2026, 11, 26, 12));
    const demo = createDemoExamRecords(new Date("2026-12-26T12:00:00"));
    const demoOnly = evaluateMilestones({ ...base, examRecords: demo }, [], new Date(2026, 11, 26));
    expect(demoOnly.filter((m) => ["first-exam", "exam-reflection", "five-exams"].includes(m.id)).every((m) => !m.earned)).toBe(true);

    const real = demo.map((item) =>
      examRecordSchema.parse({ ...item, isDemo: false, reflection: "复盘总结", nextActions: [{ id: "a1", text: "重做错题", done: false, subject: "数学", taskId: null }] }),
    );
    const realOnly = evaluateMilestones({ ...base, examRecords: real.slice(0, 5) }, [], new Date(2026, 11, 26));
    for (const id of ["first-exam", "exam-reflection", "five-exams"]) {
      expect(realOnly.find((m) => m.id === id)?.earned).toBe(true);
    }
  });
});

describe("inferSubjectFromText", () => {
  it("recognizes high school subjects from topic keywords", () => {
    expect(inferSubjectFromText("导数含参讨论 12 题")).toBe("数学");
    expect(inferSubjectFromText("英语作文续写一段")).toBe("英语");
    expect(inferSubjectFromText("物理电磁感应大题")).toBe("物理");
    expect(inferSubjectFromText("背诵英语单词 List 3")).toBe("英语");
  });

  it("returns null when there is no subject signal", () => {
    expect(inferSubjectFromText("整理书桌")).toBeNull();
    expect(inferSubjectFromText("")).toBeNull();
  });
});
