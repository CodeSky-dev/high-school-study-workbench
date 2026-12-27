import { describe, expect, it } from "vitest";
import {
  EXAM_TEMPLATES,
  StudyStore,
  actionPlanToTasks,
  actionPlanSchema,
  appStateSchema,
  buildDecomposition,
  buildPaceSectionReports,
  buildPaceAdvice,
  createEmptyState,
  distributeMinutes,
  extractScope,
  inferDecomposeMode,
  paceReportsToRecordFields,
  paceReportsToTrainingTasks,
  rebalancePaceSections,
  summarizePacePlan,
  templateToPacePlan,
  toDateKey,
  type PacePlan,
  type StorageLike,
} from "./index";

function memoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); },
  };
}

describe("task decomposition engine", () => {
  it("conserves exact budget minutes and per-step bounds across modes and budgets", () => {
    const budgets = [10, 12, 15, 25, 45, 60, 90, 120, 180, 240];
    const modes = ["start", "steady", "paper", "recite", "mistake"] as const;
    for (const budgetMinutes of budgets) {
      for (const mode of modes) {
        const steps = buildDecomposition({ title: "完成导数综合 24 题并订正", subject: "数学", mode, budgetMinutes });
        expect(steps.length).toBeGreaterThanOrEqual(3);
        expect(steps.length).toBeLessThanOrEqual(6);
        expect(steps.reduce((sum, s) => sum + s.minutes, 0)).toBe(budgetMinutes);
        for (const step of steps) {
          expect(step.minutes).toBeGreaterThanOrEqual(3);
          expect(step.minutes).toBeLessThanOrEqual(90);
          expect(step.title.length).toBeGreaterThan(0);
          expect(step.detail.length).toBeGreaterThan(10);
          expect(step.artifact.length).toBeGreaterThan(0);
          expect(step.detail.length).toBeLessThanOrEqual(240);
        }
      }
    }
  });

  it("extracts question ranges and counts accurately", () => {
    expect(extractScope("刷数学第 5-20 题")).toEqual({ count: 16, unit: "题", label: "第 5–20 题", startIndex: 5 });
    expect(extractScope("背英语单词 40 个")).toEqual({ count: 40, unit: "个", label: "40 个", startIndex: 1 });
    expect(extractScope("复习电磁感应")).toEqual({ count: null, unit: "部分", label: "核心范围", startIndex: null });
  });

  it("infers decomposition modes from natural keywords", () => {
    expect(inferDecomposeMode("数学错题重做")).toBe("mistake");
    expect(inferDecomposeMode("限时一套真题卷")).toBe("paper");
    expect(inferDecomposeMode("背 Unit 4 单词")).toBe("recite");
    expect(inferDecomposeMode("预习物理第二章")).toBe("steady");
  });

  it("distributes bounded minutes with exact sum under extreme ratios", () => {
    expect(distributeMinutes(10, [0.8, 0.1, 0.1], 3, 90)).toEqual([4, 3, 3]);
    const result = distributeMinutes(240, [0.9, 0.05, 0.05, 0.05], 3, 90);
    expect(result.reduce((a, b) => a + b, 0)).toBe(240);
    expect(Math.max(...result)).toBeLessThanOrEqual(90);
  });

  it("creates, toggles, applies idempotently and restores action plans in the store", () => {
    const ref = new Date(2026, 11, 26, 12);
    const store = new StudyStore({ storage: memoryStorage(), channel: null, initialState: createEmptyState(ref) });
    const plan = store.addActionPlan({
      title: "导数 12 题",
      subject: "数学",
      mode: "steady",
      budgetMinutes: 45,
      dueDate: "2026-12-30",
      steps: buildDecomposition({ title: "导数 12 题", subject: "数学", mode: "steady", budgetMinutes: 45 }),
    });
    const drafts = actionPlanToTasks(plan, "2026-12-26");
    expect(drafts.every((d) => d.dueDate >= "2026-12-26" && d.dueDate <= "2026-12-30")).toBe(true);

    store.toggleActionPlanStep(plan.id, plan.steps[0]!.id);
    expect(store.getSnapshot().actionPlans[0]?.steps[0]?.done).toBe(true);

    const firstCreated = store.applyActionPlanToTasks(plan.id, ref);
    expect(firstCreated).toBe(plan.steps.length);
    const secondCreated = store.applyActionPlanToTasks(plan.id, ref);
    expect(secondCreated).toBe(0);
    expect(store.getSnapshot().tasks).toHaveLength(plan.steps.length);
    expect(store.getSnapshot().tasks.find((t) => t.title.includes(plan.steps[0]!.title))?.completed).toBe(true);

    store.deleteActionPlan(plan.id);
    expect(store.getSnapshot().actionPlans).toHaveLength(0);
    store.restoreActionPlan(plan);
    expect(actionPlanSchema.parse(store.getSnapshot().actionPlans[0])).toBeTruthy();
  });

  it("parses legacy states missing new arrays with empty defaults", () => {
    const raw = createEmptyState(refDate()) as unknown as Record<string, unknown>;
    delete raw.actionPlans;
    delete raw.pacePlans;
    delete raw.paceRecords;
    const parsed = appStateSchema.parse(raw);
    expect(parsed.actionPlans).toEqual([]);
    expect(parsed.pacePlans).toEqual([]);
    expect(parsed.paceRecords).toEqual([]);
  });
});

function refDate(): Date {
  return new Date(2026, 11, 26, 12);
}

describe("exam pacing engine and persistence", () => {
  it("ships built-in exam templates whose scores and minutes add up cleanly", () => {
    for (const template of EXAM_TEMPLATES) {
      const plan = templateToPacePlan(template, refDate().toISOString());
      const summary = summarizePacePlan(plan);
      expect(summary.allocatedMinutes).toBe(template.durationMinutes);
      expect(summary.totalSectionScore).toBe(template.totalScore);
      expect(summary.errors).toEqual([]);
      expect(summary.warnings).toEqual([]);
    }
  });

  it("flags over-budget and stop-loss conflicts and rebalances exactly", () => {
    const base = templateToPacePlan(EXAM_TEMPLATES[0]!, refDate().toISOString());
    const broken: PacePlan = {
      ...base,
      sections: base.sections.map((s, i) => i === 0 ? { ...s, minutes: 50, stopMinutes: 20 } : s),
    };
    const summary = summarizePacePlan(broken);
    expect(summary.errors.length).toBeGreaterThanOrEqual(2);

    const rebalanced = rebalancePaceSections(broken.sections, 120);
    expect(rebalanced.reduce((sum, s) => sum + s.minutes, 0)).toBe(120);
    for (const s of rebalanced) expect(s.stopMinutes).toBeGreaterThanOrEqual(s.minutes);
  });

  it("produces pacing reports, actionable advice and linked training tasks", () => {
    const plan = templateToPacePlan(EXAM_TEMPLATES[0]!, refDate().toISOString());
    const results = plan.sections.map((s, i) => ({
      sectionId: s.id,
      actualSeconds: i === 0 ? s.minutes * 60 + 360 : i === 1 ? s.minutes * 60 * 0.2 : s.minutes * 60 - 120,
      skipped: i === 1,
    }));
    const reports = buildPaceSectionReports(plan.sections, results, 0.8);
    const fields = paceReportsToRecordFields(plan, reports, "2026-12-26");
    expect(fields.overCount).toBe(1);
    expect(fields.estimatedScore).toBeLessThan(150);
    expect(buildPaceAdvice(reports).length).toBeGreaterThan(0);
    const tasks = paceReportsToTrainingTasks(plan, reports, "2026-12-26");
    expect(tasks).toHaveLength(2);
    expect(tasks[0]?.kind).toBe("paper");
    expect(tasks[1]?.title).toContain("专项补练");

    const store = new StudyStore({ storage: memoryStorage(), channel: null, initialState: createEmptyState(refDate()) });
    const saved = store.savePacePlan({
      name: plan.name,
      subject: plan.subject,
      durationMinutes: plan.durationMinutes,
      totalScore: plan.totalScore,
      sections: plan.sections,
      targetRate: plan.targetRate,
    });
    expect(saved.id).not.toBe(plan.id);
    store.updateProfile({ dailyFocusGoalMinutes: 120 });
    const updated = store.savePacePlan({ ...saved, name: "我的数学配时" });
    expect(updated.id).toBe(saved.id);
    expect(store.getSnapshot().pacePlans).toHaveLength(1);

    store.addPaceRecord({ ...fields, date: toDateKey(refDate()) });
    expect(store.getSnapshot().paceRecords).toHaveLength(1);
    expect(store.getSnapshot().paceRecords[0]?.planName).toBe(plan.name);

    store.deletePacePlan(saved.id);
    expect(store.getSnapshot().pacePlans).toHaveLength(0);
    store.restorePacePlan(updated);
    expect(store.getSnapshot().pacePlans[0]?.name).toBe("我的数学配时");
  });
});
