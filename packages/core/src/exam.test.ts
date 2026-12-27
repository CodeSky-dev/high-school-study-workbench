import { describe, expect, it } from "vitest";
import {
  ASSIGNMENT_RULE_IDS,
  CORE_SUBJECTS,
  GRADE_ASSIGNMENT_RULES,
  PROVINCE_EXAM_PRESETS,
  addDaysKey,
  appStateSchema,
  buildCombinationOptions,
  buildExamSeries,
  buildExamReportMarkdown,
  computeGoalAllocation,
  computeGradeAssignment,
  createDemoExamProfile,
  createDemoExamRecords,
  createEmptyState,
  createTaskSchema,
  defaultMaxScoreForSubject,
  describeBandRankRanges,
  examRecordSchema,
  examsToCsv,
  generateExamInsights,
  getAssignmentRule,
  getCumulativePercents,
  getProvincePreset,
  sortExamsAscending,
  StudyStore,
  summarizeSubjectStats,
  toDateKey,
  validateSubjectSelection,
  type ExamProfile,
  type ExamRecord,
  type ExamRecordInput,
  type ExamSubjectScore,
  type FocusSession,
  type Subject,
} from "./index";

function scoreEntry(
  subject: Subject,
  score: number,
  maxScore = 100,
  extra: Partial<ExamSubjectScore> = {},
): ExamSubjectScore {
  return {
    subject,
    score,
    rawScore: null,
    maxScore,
    gradeRank: null,
    participants: null,
    reasons: [],
    note: "",
    ...extra,
  };
}

function sixSubjectScores(
  scores: Partial<Record<Subject, number>>,
  subjects: Subject[] = ["语文", "数学", "英语", "物理", "化学", "生物"],
): ExamSubjectScore[] {
  return subjects.map((subject) =>
    scoreEntry(subject, scores[subject] ?? 80, CORE_SUBJECTS.includes(subject) ? 150 : 100, {
      rawScore: subject === "化学" || subject === "生物" ? Math.min(100, (scores[subject] ?? 80) + 6) : null,
    }),
  );
}

function makeExam(
  id: string,
  date: string,
  scores: ExamSubjectScore[],
  extra: Partial<ExamRecord> = {},
): ExamRecord {
  return examRecordSchema.parse({
    id,
    name: `考试 ${id}`,
    date,
    type: "monthly",
    scope: "school",
    maxTotalScore: 750,
    scores,
    gradeRank: 100,
    gradeParticipants: 1000,
    classRank: 10,
    classParticipants: 50,
    cityRank: null,
    reflection: "本次考试基础题稳定，压轴题时间不足。",
    nextActions: [
      { id: `${id}-a1`, text: "重做数学解析几何错题 5 道", done: false, subject: "数学", taskId: null },
    ],
    isDemo: false,
    createdAt: `${date}T10:00:00.000Z`,
    updatedAt: `${date}T10:00:00.000Z`,
    ...extra,
  });
}

function makeInput(scores: ExamSubjectScore[], extra: Partial<ExamRecordInput> = {}): ExamRecordInput {
  return {
    name: "三月月考",
    date: "2026-03-15",
    type: "monthly",
    scope: "school",
    maxTotalScore: 750,
    scores,
    gradeRank: 120,
    gradeParticipants: 1000,
    classRank: 12,
    classParticipants: 50,
    cityRank: null,
    reflection: "数学时间分配需要优化。",
    nextActions: [
      { id: "act-1", text: "整理物理电磁感应模型错题", done: false, subject: "物理", taskId: null },
    ],
    isDemo: false,
    ...extra,
  };
}

function makeStore(initialState = createEmptyState(new Date("2026-04-01T12:00:00"))) {
  return new StudyStore({ initialState, storage: null, persistLocal: false, channel: null });
}

describe("全国新高考模式、选科与赋分规则", () => {
  it("6 套赋分规则比例之和精确为 100 且区间单调递增", () => {
    expect(ASSIGNMENT_RULE_IDS).toHaveLength(6);
    for (const id of ASSIGNMENT_RULE_IDS) {
      const rule = getAssignmentRule(id);
      expect(rule.bands.reduce((sum, band) => sum + band.percent, 0)).toBe(100);
      const cumulative = getCumulativePercents(rule);
      expect(cumulative[cumulative.length - 1]).toBe(100);
      for (const band of rule.bands) {
        expect(band.low).toBeLessThanOrEqual(band.high);
        expect(band.low).toBeGreaterThanOrEqual(rule.minScore);
        expect(band.high).toBeLessThanOrEqual(rule.maxScore);
      }
      for (const ruleItem of GRADE_ASSIGNMENT_RULES[id].bands) {
        expect(ruleItem.percent).toBeGreaterThan(0);
      }
      expect(describeBandRankRanges(rule)).toHaveLength(rule.bands.length);
    }
    expect(GRADE_ASSIGNMENT_RULES.beijing.kind).toBe("fixed");
    expect(GRADE_ASSIGNMENT_RULES.tianjin.kind).toBe("fixed");
    expect(GRADE_ASSIGNMENT_RULES.shanghai.kind).toBe("fixed");
    expect(GRADE_ASSIGNMENT_RULES["national-312"].kind).toBe("linear");
    expect(GRADE_ASSIGNMENT_RULES.zhejiang.kind).toBe("linear");
    expect(GRADE_ASSIGNMENT_RULES.shandong.kind).toBe("linear");
  });

  it("北京 5 等 21 级固定赋分边界正确（级内同分，区间边界归入前一级）", () => {
    const cases: [number, number, string][] = [
      [1, 100, "A1"],
      [1.5, 97, "A2"],
      [2, 97, "A2"],
      [3, 97, "A2"],
      [3.1, 94, "A3"],
      [6, 94, "A3"],
      [6.1, 91, "A4"],
      [15, 88, "A5"],
      [15.1, 85, "B1"],
      [55, 73, "B5"],
      [55.1, 70, "C1"],
      [99, 43, "D5"],
      [100, 40, "E"],
    ];
    for (const [topPct, expectedScore, label] of cases) {
      const result = computeGradeAssignment("beijing", {
        rawScore: 60,
        rank: topPct,
        participants: 100,
      });
      expect(result.score).toBe(expectedScore);
      expect(result.bandLabel).toBe(label);
      expect(result.percentileTop).toBe(topPct);
    }
    // 固定分规则不依赖 Y1/Y2 区间
    expect(computeGradeAssignment("beijing", { rawScore: 99, bandIndex: 0 }).score).toBe(100);
    expect(computeGradeAssignment("beijing", { rawScore: 10, bandIndex: 20 }).score).toBe(40);
  });

  it("天津 21 级与上海 11 级固定赋分边界正确", () => {
    expect(computeGradeAssignment("tianjin", { rawScore: 80, rank: 2, participants: 100 }).score).toBe(100);
    expect(computeGradeAssignment("tianjin", { rawScore: 80, rank: 2.5, participants: 100 }).score).toBe(97);
    expect(computeGradeAssignment("tianjin", { rawScore: 80, rank: 5, participants: 100 }).score).toBe(97);
    expect(computeGradeAssignment("tianjin", { rawScore: 80, rank: 20, participants: 100 }).score).toBe(88);
    expect(computeGradeAssignment("tianjin", { rawScore: 80, rank: 20.1, participants: 100 }).score).toBe(85);
    expect(computeGradeAssignment("tianjin", { rawScore: 80, rank: 100, participants: 100 }).score).toBe(40);

    expect(computeGradeAssignment("shanghai", { rawScore: 80, rank: 5, participants: 100 }).score).toBe(70);
    expect(computeGradeAssignment("shanghai", { rawScore: 80, rank: 5.5, participants: 100 }).score).toBe(67);
    expect(computeGradeAssignment("shanghai", { rawScore: 80, rank: 15, participants: 100 }).score).toBe(67);
    expect(computeGradeAssignment("shanghai", { rawScore: 80, rank: 95, participants: 100 }).score).toBe(43);
    expect(computeGradeAssignment("shanghai", { rawScore: 80, rank: 95.5, participants: 100 }).score).toBe(40);
  });

  it("3+1+2 通用五等级线性换算与官方算例一致（Y=87, [84,95] → 90）", () => {
    const official = computeGradeAssignment("national-312", {
      rawScore: 87,
      bandIndex: 0,
      rawBandLow: 84,
      rawBandHigh: 95,
    });
    expect(official.score).toBe(90);
    expect(official.estimatedInterval).toBe(false);

    // 官方经典 B 等级算例：Y=75, Y1=61, Y2=82 → 71 + 14*14/21 = 80.33 → 80
    const bExample = computeGradeAssignment("national-312", {
      rawScore: 75,
      rank: 30,
      participants: 100,
      rawBandLow: 61,
      rawBandHigh: 82,
    });
    expect(bExample.bandLabel).toBe("B");
    expect(bExample.score).toBe(80);

    // Y2 === Y1 的退化保护
    const degenerate = computeGradeAssignment("national-312", {
      rawScore: 80,
      bandIndex: 0,
      rawBandLow: 90,
      rawBandHigh: 90,
    });
    expect(degenerate.score).toBe(100);

    // 未给区间时给出估算区间标记
    const estimated = computeGradeAssignment("national-312", { rawScore: 72, bandIndex: 1 });
    expect(estimated.estimatedInterval).toBe(true);
    expect(estimated.score).toBeGreaterThanOrEqual(71);
    expect(estimated.score).toBeLessThanOrEqual(85);
  });

  it("3+1+2 未手填 Y1/Y2 时按排名位次在等级内等比例插值，绝不塌缩为中点常数", () => {
    // B 等级为累计前 15%–50%（赋分 71–85）：同在 B 等级内，位次越靠前赋分必须越高
    const top18 = computeGradeAssignment("national-312", { rawScore: 70, rank: 18, participants: 100 });
    const top32 = computeGradeAssignment("national-312", { rawScore: 70, rank: 32, participants: 100 });
    const top48 = computeGradeAssignment("national-312", { rawScore: 70, rank: 48, participants: 100 });
    expect(top18.bandLabel).toBe("B");
    expect(top48.bandLabel).toBe("B");
    expect(top18.score).toBeGreaterThan(top32.score);
    expect(top32.score).toBeGreaterThan(top48.score);
    for (const r of [top18, top32, top48]) {
      expect(r.score).toBeGreaterThanOrEqual(71);
      expect(r.score).toBeLessThanOrEqual(85);
      expect(r.estimatedInterval).toBe(true);
      expect(r.effectiveRawLow).not.toBeNull();
      expect(r.effectiveRawHigh).not.toBeNull();
    }

    // 全百分位扫描：线性规则赋分随排名百分位单调不增，且相邻步长无断崖跳变
    for (const ruleId of ["national-312", "zhejiang", "shandong"] as const) {
      let prevScore = 101;
      for (let step = 1; step <= 200; step += 1) {
        const pct = step * 0.5;
        // 以 10000 名参考考生表达小数百分位，确保每步 rank >= 50 人为合法排名
        const r = computeGradeAssignment(ruleId, { rawScore: 70, rank: pct * 100, participants: 10000 });
        const rule = getAssignmentRule(ruleId);
        const band = rule.bands[r.bandIndex]!;
        expect(r.score).toBeGreaterThanOrEqual(band.low);
        expect(r.score).toBeLessThanOrEqual(band.high);
        expect(r.score).toBeLessThanOrEqual(prevScore);
        expect(prevScore - r.score).toBeLessThanOrEqual(4);
        prevScore = r.score;
      }
    }
  });

  it("3+1+2 既无排名又无区间时明确按中位估算并说明，手填 Y1/Y2 优先于排名估算", () => {
    const noInfo = computeGradeAssignment("national-312", { rawScore: 55, bandIndex: 1 });
    expect(noInfo.score).toBe(78);
    expect(noInfo.formulaText).toContain("未提供单科排名百分位");
    expect(noInfo.formulaText).not.toContain("NaN");

    const customWins = computeGradeAssignment("national-312", {
      rawScore: 75,
      rank: 45, // 排名落在 B 靠后位置，但用户提供了精确区间 [61, 82]，应以区间公式为准
      participants: 100,
      rawBandLow: 61,
      rawBandHigh: 82,
    });
    expect(customWins.estimatedInterval).toBe(false);
    expect(customWins.score).toBe(80);
  });

  it("浙江 20 区间与山东 8 等级区间参数正确", () => {
    const zj = GRADE_ASSIGNMENT_RULES.zhejiang;
    expect(zj.bands).toHaveLength(20);
    expect(zj.bands[0]).toMatchObject({ percent: 3, low: 97, high: 100 });
    expect(zj.bands[1]).toMatchObject({ percent: 3, low: 94, high: 96 });
    expect(zj.bands[19]).toMatchObject({ percent: 1, low: 40, high: 42 });
    const zjResult = computeGradeAssignment("zhejiang", {
      rawScore: 80,
      bandIndex: 5,
      rawBandLow: 70,
      rawBandHigh: 85,
    });
    // 第 6 区间 low/high 在 [76, 79]
    expect(zjResult.score).toBeGreaterThanOrEqual(zj.bands[5]!.low);
    expect(zjResult.score).toBeLessThanOrEqual(zj.bands[5]!.high);

    const sdResult = computeGradeAssignment("shandong", {
      rawScore: 50,
      bandIndex: 4,
      rawBandLow: 40,
      rawBandHigh: 60,
    });
    // C 等级区间 [51, 60]：51 + (50-40)*9/20 = 55.5 → 四舍五入 56
    expect(sdResult.bandLabel).toBe("C");
    expect(sdResult.score).toBe(56);
  });

  it("31 省映射完整，默认满分与选科校验符合 3+1+2 / 3+3 标准", () => {
    expect(PROVINCE_EXAM_PRESETS).toHaveLength(31);
    expect(new Set(PROVINCE_EXAM_PRESETS.map((item) => item.name)).size).toBe(31);
    expect(getProvincePreset("广东")).toMatchObject({ mode: "3+1+2", ruleId: "national-312" });
    expect(getProvincePreset("北京")).toMatchObject({ mode: "3+3", ruleId: "beijing" });
    expect(getProvincePreset("天津")).toMatchObject({ mode: "3+3", ruleId: "tianjin" });
    expect(getProvincePreset("上海")).toMatchObject({ mode: "3+3", ruleId: "shanghai", electiveMaxScore: 70 });
    expect(getProvincePreset("浙江")).toMatchObject({ mode: "3+3", ruleId: "zhejiang" });
    expect(getProvincePreset("山东")).toMatchObject({ mode: "3+3", ruleId: "shandong" });

    expect(defaultMaxScoreForSubject("数学")).toBe(150);
    expect(defaultMaxScoreForSubject("物理", { province: "上海", mode: "3+3" })).toBe(70);
    expect(defaultMaxScoreForSubject("物理", { province: "广东", mode: "3+1+2" })).toBe(100);

    expect(buildCombinationOptions("3+1+2")).toHaveLength(12);
    expect(buildCombinationOptions("3+3")).toHaveLength(20);
    for (const option of buildCombinationOptions("3+1+2")) {
      expect(validateSubjectSelection("3+1+2", option.subjects).valid).toBe(true);
    }
    for (const option of buildCombinationOptions("3+3")) {
      expect(validateSubjectSelection("3+3", option.subjects).valid).toBe(true);
    }

    expect(validateSubjectSelection("3+1+2", ["语文", "数学", "英语", "物理", "化学", "生物"]).valid).toBe(true);
    expect(validateSubjectSelection("3+1+2", ["语文", "数学", "英语", "物理", "历史", "生物"]).valid).toBe(false);
    expect(validateSubjectSelection("3+3", ["语文", "数学", "英语", "物理", "化学", "政治"]).valid).toBe(true);
    expect(validateSubjectSelection("3+3", ["语文", "数学", "英语", "物理", "化学", "物理"]).valid).toBe(false);
    expect(validateSubjectSelection("3+3", ["语文", "数学", "英语", "物理", "化学"]).valid).toBe(false);
  });
});

describe("成绩 Schema 与 StudyStore 增删改与行动项闭环", () => {
  it("旧版 AppState 缺少新字段时可平滑补齐默认值", () => {
    const legacy = JSON.parse(JSON.stringify(createEmptyState())) as Record<string, unknown>;
    delete legacy.examProfile;
    delete legacy.examRecords;
    const parsed = appStateSchema.parse(legacy);
    expect(parsed.examProfile).toBeNull();
    expect(parsed.examRecords).toEqual([]);
    expect(createEmptyState().examRecords).toEqual([]);
  });

  it("严格拒绝分数超满分、科目重复、年级排名超人数", () => {
    expect(
      examRecordSchema.safeParse({
        ...makeInput(sixSubjectScores({})),
        scores: [scoreEntry("数学", 151, 150)],
      }).success,
    ).toBe(false);
    expect(
      examRecordSchema.safeParse({
        ...makeInput(sixSubjectScores({})),
        scores: [scoreEntry("数学", 120, 150), scoreEntry("数学", 110, 150)],
      }).success,
    ).toBe(false);
    expect(
      examRecordSchema.safeParse({
        ...makeInput(sixSubjectScores({})),
        gradeRank: 1200,
        gradeParticipants: 1000,
      }).success,
    ).toBe(false);
  });

  it("支持成绩增、改、删、撤销恢复与考试档案原子恢复", () => {
    const store = makeStore();
    const profileInput = createDemoExamProfile();
    store.saveExamProfile(profileInput);
    expect(store.getSnapshot().examProfile?.subjects).toHaveLength(6);

    const created = store.addExamRecord(makeInput(sixSubjectScores({})));
    expect(store.getSnapshot().examRecords).toHaveLength(1);
    expect(created.id).toBeTruthy();

    store.updateExamRecord(created.id, {
      ...makeInput(sixSubjectScores({ 数学: 135 })),
      name: "三月月考（修订）",
    });
    expect(store.getSnapshot().examRecords[0]?.name).toBe("三月月考（修订）");
    expect(() =>
      store.updateExamRecord("missing-id", makeInput(sixSubjectScores({}))),
    ).toThrow();

    const snapshot = store.getSnapshot().examRecords[0]!;
    store.deleteExamRecord(created.id);
    expect(store.getSnapshot().examRecords).toHaveLength(0);
    store.restoreExamRecord(snapshot);
    expect(store.getSnapshot().examRecords[0]?.id).toBe(created.id);

    const prevWorkspace = {
      examProfile: store.getSnapshot().examProfile,
      examRecords: store.getSnapshot().examRecords,
    };
    store.restoreExamWorkspace({
      examProfile: null,
      examRecords: createDemoExamRecords(new Date("2026-04-01T12:00:00")),
    });
    expect(store.getSnapshot().examRecords.every((item) => item.isDemo)).toBe(true);
    store.restoreExamWorkspace(prevWorkspace);
    expect(store.getSnapshot().examRecords).toHaveLength(1);
    expect(store.getSnapshot().examProfile?.province).toBe("广东");
  });

  it("行动项勾选、编辑、生成任务幂等且自动关联 taskId", () => {
    const store = makeStore();
    const exam = store.addExamRecord(makeInput(sixSubjectScores({})));

    store.toggleExamActionItem(exam.id, "act-1");
    expect(store.getSnapshot().examRecords[0]?.nextActions[0]?.done).toBe(true);

    store.upsertExamActionItem(exam.id, { id: "act-1", text: "限时训练电磁感应大题 4 道", subject: "物理" });
    expect(store.getSnapshot().examRecords[0]?.nextActions[0]?.text).toContain("限时训练");
    expect(store.getSnapshot().examRecords[0]?.nextActions).toHaveLength(1);

    const task1 = store.createTaskForExamAction(exam.id, "act-1", new Date(2026, 3, 1));
    const task2 = store.createTaskForExamAction(exam.id, "act-1", new Date(2026, 3, 5));
    expect(task1).not.toBeNull();
    expect(task2?.id).toBe(task1?.id);
    expect(store.getSnapshot().tasks).toHaveLength(1);
    expect(store.getSnapshot().tasks[0]?.subject).toBe("物理");
    expect(store.getSnapshot().examRecords[0]?.nextActions[0]?.taskId).toBe(task1?.id);

    // 未指定科目的行动项回退到本场得分率最低科
    store.upsertExamActionItem(exam.id, { text: "补 weakest 科目基础题", subject: null });
    const second = store.getSnapshot().examRecords[0]!.nextActions[1]!;
    const weakestTask = store.createTaskForExamAction(exam.id, second.id);
    const weakestSubject = [...exam.scores].sort((a, b) => a.score / a.maxScore - b.score / b.maxScore)[0]!.subject;
    expect(weakestTask?.subject).toBe(weakestSubject);

    store.deleteExamActionItem(exam.id, second.id);
    expect(store.getSnapshot().examRecords[0]?.nextActions).toHaveLength(1);
  });

  it("演示成绩仅在显式载入后出现，清除时不触碰真实成绩", () => {
    const store = makeStore();
    expect(store.getSnapshot().examRecords).toHaveLength(0);
    store.addExamRecord(makeInput(sixSubjectScores({})));
    store.replaceExamRecords([
      ...store.getSnapshot().examRecords,
      ...createDemoExamRecords(new Date("2026-04-01T12:00:00")),
    ]);
    expect(store.getSnapshot().examRecords.filter((r) => r.isDemo)).toHaveLength(7);
    store.clearDemoExamRecords();
    expect(store.getSnapshot().examRecords).toHaveLength(1);
    expect(store.getSnapshot().examRecords[0]?.isDemo).toBe(false);
  });
});

describe("成绩序列、涨跌归因、目标分配与 CSV 导出", () => {
  const profile = createDemoExamProfile();

  it("按日期升序构建序列、回退单科参考人数，并精确守恒瀑布归因", () => {
    const e1 = makeExam("e1", "2026-01-10", sixSubjectScores({ 数学: 100, 语文: 110, 英语: 110 }), {
      gradeRank: 200,
      gradeParticipants: 1000,
    });
    const e2 = makeExam("e2", "2026-02-10", sixSubjectScores({ 数学: 118, 语文: 108, 英语: 112 }), {
      gradeRank: 150,
      gradeParticipants: 1000,
    });
    // e2 少考化学、生物（缺科考试）
    const e3 = makeExam(
      "e3",
      "2026-03-10",
      [scoreEntry("语文", 120, 150), scoreEntry("数学", 120, 150), scoreEntry("英语", 115, 150), scoreEntry("物理", 82, 100)],
      { type: "mock" },
    );
    const series = buildExamSeries([e3, e2, e1], profile, { baselineMode: "previous" });
    expect(series.map((p) => p.exam.id)).toEqual(["e1", "e2", "e3"]);
    expect(series[0]?.baseline).toBeNull();
    expect(series[1]?.deltaTotal).toBe(18); // +18 - 2 + 2 = +18
    expect(series[1]?.deltaTotal).toBe(
      sixSubjectSum(e2) - sixSubjectSum(e1),
    );
    expect(series[1]?.deltaGradeRank).toBe(50);
    expect(series[1]?.gradeTopPercentChange).toBe(5);

    // 单科未填 participants 时回退到年级参考人数 1000
    expect(series[1]?.bySubject["数学"]?.participants).toBe(1000);
    expect(series[1]?.sharedDeltaTotal).toBe(
      series[1]!.subjects.reduce((sum, s) => sum + (s.deltaScore ?? 0), 0),
    );

    // 缺科时 isFullSelection=false，且 sharedDeltaTotal 只对共有科目求和，与 deltaTotal 区分
    expect(series[2]?.isFullSelection).toBe(false);
    expect(series[2]?.missingSubjects).toEqual(["化学", "生物"]);
    expect(series[2]?.sharedSubjectCount).toBe(4);
    expect(series[2]?.sharedDeltaTotal).toBe(
      series[2]!.subjects.reduce((sum, s) => sum + (s.deltaScore ?? 0), 0),
    );
    expect(series[2]?.deltaTotal).not.toBe(series[2]?.sharedDeltaTotal);
  });

  it("基准模式支持同类型优先与指定基准考试", () => {
    const a = makeExam("a", "2026-01-05", sixSubjectScores({ 数学: 100 }), { type: "monthly" });
    const b = makeExam("b", "2026-02-05", sixSubjectScores({ 数学: 120 }), { type: "final" });
    const c = makeExam("c", "2026-03-05", sixSubjectScores({ 数学: 125 }), { type: "monthly" });
    const sameType = buildExamSeries([a, b, c], profile, { baselineMode: "same-type" });
    expect(sameType[2]?.baseline?.id).toBe("a");
    const custom = buildExamSeries([a, b, c], profile, { baselineMode: "custom", explicitBaselineId: "b" });
    expect(custom[2]?.baseline?.id).toBe("b");
    const none = buildExamSeries([a, b, c], profile, { baselineMode: "none" });
    expect(none[2]?.baseline).toBeNull();
  });

  it("单科统计给出波动性评级与赋分均值", () => {
    const stable = [80, 81, 79, 80].map((v, i) =>
      makeExam(`s${i}`, `2026-01-0${i + 1}`, sixSubjectScores({ 化学: v })),
    );
    const volatile = [60, 95, 62, 94].map((v, i) =>
      makeExam(`v${i}`, `2026-01-0${i + 1}`, sixSubjectScores({ 化学: v })),
    );
    const stableStat = summarizeSubjectStats(buildExamSeries(stable, profile), "化学");
    const volatileStat = summarizeSubjectStats(buildExamSeries(volatile, profile), "化学");
    expect(stableStat.volatilityLabel).toBe("发挥稳定");
    expect(volatileStat.volatilityLabel).toBe("波动较大");
    expect(stableStat.averageAssignedDelta).toBe(-6);
  });

  it("目标差距分配非负、单科不超满分，总体增量守恒（未达满分上限时）", () => {
    const exam = makeExam("g1", "2026-03-01", sixSubjectScores({ 语文: 110, 数学: 100, 英语: 110, 物理: 70, 化学: 65, 生物: 60 }));
    const targetProfile: ExamProfile = { ...profile, targetTotalScore: 620 };
    const allocation = computeGoalAllocation(targetProfile, buildExamSeries([exam], targetProfile));
    expect(allocation).not.toBeNull();
    expect(allocation!.surplus).toBe(false);
    expect(allocation!.gap).toBeCloseTo(620 - 515, 1);
    const deltaSum = allocation!.allocations.reduce((sum, item) => sum + item.suggestedDelta, 0);
    expect(deltaSum).toBeGreaterThanOrEqual(allocation!.gap - 6);
    expect(deltaSum).toBeLessThanOrEqual(allocation!.gap + 6);
    for (const item of allocation!.allocations) {
      expect(item.suggestedDelta).toBeGreaterThanOrEqual(0);
      expect(item.suggestedTarget).toBeLessThanOrEqual(item.maxScore);
    }
  });

  it("CSV 导出包含 BOM 并正确转义逗号与引号", () => {
    const exam = makeExam("c1", "2026-03-01", sixSubjectScores({}), {
      name: "三月,联考 \"A卷\"",
      reflection: "第一行\n第二行,含逗号",
    });
    const csv = examsToCsv([exam], profile);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"三月,联考 ""A卷"""');
    expect(csv).toContain('"第一行\n第二行,含逗号"');
  });
});

function sixSubjectSum(exam: ExamRecord): number {
  return exam.scores.reduce((sum, s) => sum + s.score, 0);
}

describe("笃学自动诊断引擎", () => {
  const profile = createDemoExamProfile();

  it("无数据时给出诚实引导，不虚构结论", () => {
    const report = generateExamInsights({
      records: [],
      profile,
      sessions: [],
      todayKey: "2026-04-01",
    });
    expect(report.items).toHaveLength(0);
    expect(report.readiness.canCompare).toBe(false);
    expect(report.readiness.message).toContain("录入第 1 场");
  });

  it("综合触发最大拖累科、连续回落、分数排名背离、赋分负增益、时间不足与高投入低转化，且动作均可转任务", () => {
    const scores1 = sixSubjectScores({ 语文: 115, 数学: 120, 英语: 122, 物理: 85, 化学: 85, 生物: 85 });
    const scores2 = sixSubjectScores({ 语文: 114, 数学: 96, 英语: 124, 物理: 86, 化学: 80, 生物: 82 });
    // 数学再跌，物理跌得更多成为最大拖累；分数略降但排名大幅后退，构造分数与排名同向后再反向
    const scores3 = sixSubjectScores({ 语文: 112, 数学: 82, 英语: 126, 物理: 62, 化学: 76, 生物: 80 });
    // 化学原始分远高于赋分（负增益）
    scores1.find((s) => s.subject === "化学")!.rawScore = 95;
    scores2.find((s) => s.subject === "化学")!.rawScore = 90;
    scores3.find((s) => s.subject === "化学")!.rawScore = 86;

    // 再给一场“分数上涨但排名后退”的背离场景单独测
    const e1 = makeExam("r1", "2026-01-10", sixSubjectScores({ 数学: 100 }), {
      gradeRank: 200,
      gradeParticipants: 1000,
    });
    const e2 = makeExam("r2", "2026-02-10", sixSubjectScores({ 数学: 110 }), {
      gradeRank: 320,
      gradeParticipants: 1000,
    });
    const divergence = generateExamInsights({
      records: [e1, e2],
      profile,
      sessions: [],
      todayKey: "2026-02-15",
    });
    expect(divergence.items.some((i) => i.id === "score-rank-divergence")).toBe(true);

    const today = "2026-03-20";
    const exams = [
      makeExam("m1", "2026-03-01", scores1, { gradeRank: 100, gradeParticipants: 1000 }),
      makeExam("m2", "2026-03-10", scores2, { gradeRank: 120, gradeParticipants: 1000 }),
      makeExam("m3", today, scores3, {
        gradeRank: 150,
        gradeParticipants: 1000,
        reflection: "",
        nextActions: [],
      }),
    ];
    // 物理近 14 天投入占比超过 20%，但物理分数下降 → 高投入低转化；且物理时间不足错因多次出现
    for (const exam of exams) {
      for (const s of exam.scores) {
        if (s.subject === "物理" || s.subject === "数学") {
          s.reasons = ["time", "calculation"];
        }
      }
    }
    const sessions: FocusSession[] = Array.from({ length: 10 }, (_, i) => {
      const date = toDateKey(new Date(Date.parse("2026-03-14T00:00:00") + i * 24 * 3600 * 1000));
      return {
        id: `sess-${i}`,
        taskId: null,
        subject: i < 7 ? "物理" : "语文",
        minutes: 60,
        mode: "pomodoro",
        date,
        startedAt: `${date}T08:00:00.000Z`,
        completedAt: `${date}T09:00:00.000Z`,
      } satisfies FocusSession;
    });

    const report = generateExamInsights({ records: exams, profile, sessions, todayKey: today });
    const ids = report.items.map((i) => i.id);
    expect(ids).toContain("trend-streak-down");
    expect(ids.some((id) => id.startsWith("drag-"))).toBe(true);
    expect(ids).toContain("structure-imbalance");
    expect(ids.some((id) => id.startsWith("assignment-negative-"))).toBe(true);
    expect(ids).toContain("effort-low-return-物理");
    expect(ids).toContain("reason-time");
    expect(ids).toContain("reflection-missing");
    expect(ids).toContain("goal-gap");

    const paceItem = report.items.find((i) => i.id === "reason-time");
    expect(paceItem?.action?.type).toBe("pace");

    const createActions = report.items.flatMap((item) =>
      [item.action, item.secondaryAction].filter(
        (a): a is NonNullable<typeof a> => a !== null && a.type === "create-task",
      ),
    );
    expect(createActions.length).toBeGreaterThan(0);
    for (const action of createActions) {
      if (action.type !== "create-task") continue;
      const parsed = createTaskSchema.safeParse({
        title: action.title,
        subject: action.subject,
        kind: action.taskKind,
        priority: "high",
        dueDate: addDaysKey(today, 3),
        estimatedPomodoros: action.pomodoros,
        notes: "自动诊断建议",
      });
      expect(parsed.success).toBe(true);
    }

    const md = buildExamReportMarkdown({
      records: exams,
      profile,
      sessions,
      todayKey: today,
      studentName: "测试同学",
    });
    expect(md).toContain("# 笃学 · 成绩跟踪与自动诊断报告");
    expect(md).toContain("## 一、自动诊断摘要");
    expect(md).toContain("## 二、历次考试成绩一览");
    expect(md).toContain("测试同学");

    // 排序确定性
    expect(sortExamsAscending(exams)[0]?.id).toBe("m1");
  });
});
