import { addDaysKey, toDateKey } from "./date";
import { distributeMinutes } from "./decompose";
import {
  CORE_SUBJECTS,
  computeGradeAssignment,
  defaultMaxScoreForSubject,
  getAssignmentRule,
} from "./exam-standards";
import { SUBJECTS } from "./schemas";
import {
  EXAM_SCOPE_META,
  EXAM_TYPE_META,
  type ErrorReason,
  type ExamProfile,
  type ExamRecord,
  type ExamSubjectScore,
  type GaokaoMode,
  type Subject,
} from "./schemas";

export type ExamBaselineMode = "previous" | "same-type" | "same-scope" | "custom" | "none";

export interface SubjectPoint {
  subject: Subject;
  score: number;
  rawScore: number | null;
  maxScore: number;
  /** Score rate 0–100 (1 decimal). */
  rate: number;
  /** Assigned minus raw score (only for entries with rawScore). */
  assignedDelta: number | null;
  gradeRank: number | null;
  participants: number | null;
  /** Top X percent (lower is better). */
  rankTopPercent: number | null;
  deltaScore: number | null;
  deltaRate: number | null;
  /** Positive = moved up N places. */
  rankChange: number | null;
  /** Positive = percentile improved (moved toward top) by N percentage points. */
  rankTopPercentChange: number | null;
  reasons: ErrorReason[];
  note: string;
  inBaseline: boolean;
}

export interface ExamPoint {
  exam: ExamRecord;
  baseline: ExamRecord | null;
  totalScore: number;
  totalMaxScore: number;
  totalRate: number;
  subjectCount: number;
  expectedSubjects: Subject[];
  missingSubjects: Subject[];
  isFullSelection: boolean;
  deltaTotal: number | null;
  /** Sum of score deltas over subjects present in both exams; waterfall converges to this exactly. */
  sharedDeltaTotal: number | null;
  sharedSubjectCount: number;
  hasIdenticalSubjects: boolean;
  gradeRank: number | null;
  gradeParticipants: number | null;
  gradeTopPercent: number | null;
  /** Positive = moved up N places. */
  deltaGradeRank: number | null;
  /** Positive = improved toward top by N percentage points. */
  gradeTopPercentChange: number | null;
  classRank: number | null;
  classParticipants: number | null;
  classTopPercent: number | null;
  deltaClassRank: number | null;
  cityRank: number | null;
  subjects: SubjectPoint[];
  bySubject: Partial<Record<Subject, SubjectPoint>>;
  actionDoneCount: number;
  actionTotalCount: number;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function topPercent(rank: number | null, participants: number | null): number | null {
  if (rank === null || participants === null || rank < 1 || participants < 1 || rank > participants) return null;
  return round1(Math.min(100, (rank / participants) * 100));
}

export function sortExamsAscending(records: readonly ExamRecord[]): ExamRecord[] {
  return [...records].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

export function sortExamsDescending(records: readonly ExamRecord[]): ExamRecord[] {
  return sortExamsAscending(records).reverse();
}

export function pickBaselineExam(
  ascending: readonly ExamRecord[],
  current: ExamRecord,
  mode: ExamBaselineMode,
  explicitBaselineId?: string | null,
): ExamRecord | null {
  if (mode === "none") return null;
  if (mode === "custom" && explicitBaselineId) {
    return ascending.find((item) => item.id === explicitBaselineId && item.id !== current.id) ?? null;
  }
  const index = ascending.findIndex((item) => item.id === current.id);
  const earlier = index > 0 ? ascending.slice(0, index).reverse() : [];
  if (mode === "same-type") {
    return earlier.find((item) => item.type === current.type) ?? earlier[0] ?? null;
  }
  if (mode === "same-scope") {
    return earlier.find((item) => item.scope === current.scope) ?? earlier[0] ?? null;
  }
  return earlier[0] ?? null;
}

export function resolveOrderedSubjects(profile: ExamProfile | null, records: readonly ExamRecord[]): Subject[] {
  const ordered: Subject[] = [];
  const push = (subject: Subject) => {
    if (!ordered.includes(subject)) ordered.push(subject);
  };
  if (profile) profile.subjects.forEach(push);
  for (const item of SUBJECTS) {
    if (records.some((record) => record.scores.some((s) => s.subject === item))) push(item);
  }
  return ordered;
}

export function buildExamPoint(
  exam: ExamRecord,
  baseline: ExamRecord | null,
  orderedSubjects: readonly Subject[],
): ExamPoint {
  const expectedSubjects = orderedSubjects.length > 0 ? [...orderedSubjects] : exam.scores.map((s) => s.subject);
  const sortedScores = [...exam.scores].sort((a, b) => {
    const ia = expectedSubjects.indexOf(a.subject);
    const ib = expectedSubjects.indexOf(b.subject);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });

  const totalScore = round1(sortedScores.reduce((sum, item) => sum + item.score, 0));
  const totalMaxScore = sortedScores.reduce((sum, item) => sum + item.maxScore, 0);
  const totalRate = totalMaxScore > 0 ? round1((totalScore / totalMaxScore) * 100) : 0;
  const missingSubjects = expectedSubjects.filter((subject) => !sortedScores.some((item) => item.subject === subject));

  const baseScores = baseline?.scores ?? [];
  const sharedEntries = sortedScores.filter((entry) =>
    baseScores.some((base) => base.subject === entry.subject),
  );
  const sharedDeltaTotal =
    baseline !== null
      ? round1(sharedEntries.reduce((sum, entry) => {
          const base = baseScores.find((b) => b.subject === entry.subject)!;
          return sum + (entry.score - base.score);
        }, 0))
      : null;

  const subjects: SubjectPoint[] = sortedScores.map((entry: ExamSubjectScore) => {
    const base = baseScores.find((b) => b.subject === entry.subject) ?? null;
    const participants = entry.participants ?? exam.gradeParticipants ?? null;
    const rankTopPercent = topPercent(entry.gradeRank, participants);
    const baseParticipants = base ? (base.participants ?? baseline?.gradeParticipants ?? null) : null;
    const baseTopPercent = base ? topPercent(base.gradeRank, baseParticipants) : null;
    return {
      subject: entry.subject,
      score: entry.score,
      rawScore: entry.rawScore,
      maxScore: entry.maxScore,
      rate: entry.maxScore > 0 ? round1((entry.score / entry.maxScore) * 100) : 0,
      assignedDelta: entry.rawScore !== null ? round1(entry.score - entry.rawScore) : null,
      gradeRank: entry.gradeRank,
      participants: entry.participants ?? exam.gradeParticipants ?? null,
      rankTopPercent,
      deltaScore: base ? round1(entry.score - base.score) : null,
      deltaRate: base ? round1((entry.score / entry.maxScore - base.score / base.maxScore) * 100) : null,
      rankChange: base?.gradeRank != null && entry.gradeRank !== null ? base.gradeRank - entry.gradeRank : null,
      rankTopPercentChange:
        rankTopPercent !== null && baseTopPercent !== null ? round1(baseTopPercent - rankTopPercent) : null,
      reasons: entry.reasons,
      note: entry.note,
      inBaseline: base !== null,
    };
  });

  const gradeParticipants = exam.gradeParticipants ?? null;
  const gradeTopPercent = topPercent(exam.gradeRank, gradeParticipants);
  const baseGradeTopPercent = baseline
    ? topPercent(baseline.gradeRank, baseline.gradeParticipants ?? null)
    : null;
  const classTopPercent = topPercent(exam.classRank, exam.classParticipants);

  const bySubject: Partial<Record<Subject, SubjectPoint>> = {};
  for (const item of subjects) bySubject[item.subject] = item;

  return {
    exam,
    baseline,
    totalScore,
    totalMaxScore,
    totalRate,
    subjectCount: sortedScores.length,
    expectedSubjects,
    missingSubjects,
    isFullSelection: missingSubjects.length === 0,
    deltaTotal: baseline
      ? round1(totalScore - baseline.scores.reduce((sum, item) => sum + item.score, 0))
      : null,
    sharedDeltaTotal,
    sharedSubjectCount: sharedEntries.length,
    hasIdenticalSubjects:
      baseline !== null &&
      sharedEntries.length === sortedScores.length &&
      baseScores.length === sortedScores.length,
    gradeRank: exam.gradeRank,
    gradeParticipants,
    gradeTopPercent,
    deltaGradeRank:
      baseline?.gradeRank != null && exam.gradeRank !== null ? baseline.gradeRank - exam.gradeRank : null,
    gradeTopPercentChange:
      gradeTopPercent !== null && baseGradeTopPercent !== null
        ? round1(baseGradeTopPercent - gradeTopPercent)
        : null,
    classRank: exam.classRank,
    classParticipants: exam.classParticipants,
    classTopPercent,
    deltaClassRank:
      baseline?.classRank != null && exam.classRank !== null ? baseline.classRank - exam.classRank : null,
    cityRank: exam.cityRank,
    subjects,
    bySubject,
    actionDoneCount: exam.nextActions.filter((action) => action.done).length,
    actionTotalCount: exam.nextActions.length,
  };
}

export interface BuildExamSeriesOptions {
  baselineMode?: ExamBaselineMode;
  explicitBaselineId?: string | null;
  /** Override expected subject order (e.g. all historical subjects vs current six). */
  orderedSubjects?: Subject[];
}

export function buildExamSeries(
  records: readonly ExamRecord[],
  profile: ExamProfile | null,
  options: BuildExamSeriesOptions = {},
): ExamPoint[] {
  const ascending = sortExamsAscending(records);
  const orderedSubjects = options.orderedSubjects ?? resolveOrderedSubjects(profile, records);
  const mode = options.baselineMode ?? "previous";
  return ascending.map((exam) =>
    buildExamPoint(exam, pickBaselineExam(ascending, exam, mode, options.explicitBaselineId), orderedSubjects),
  );
}

export function summarizeSubjectStats(series: readonly ExamPoint[], subject: Subject) {
  const points = series.filter((point) => point.bySubject[subject] !== undefined);
  const rates = points.map((point) => point.bySubject[subject]!.rate);
  const scores = points.map((point) => point.bySubject[subject]!.score);
  const meanRate = rates.length > 0 ? rates.reduce((sum, r) => sum + r, 0) / rates.length : 0;
  const variance = rates.length > 0
    ? rates.reduce((sum, r) => sum + (r - meanRate) ** 2, 0) / rates.length
    : 0;
  const rateStdDev = round1(Math.sqrt(variance));
  const rankTops = points
    .map((point) => point.bySubject[subject]!.rankTopPercent)
    .filter((value): value is number => value !== null);
  const assignedDeltas = points
    .map((point) => point.bySubject[subject]!.assignedDelta)
    .filter((value): value is number => value !== null);

  const volatilityLabel =
    rates.length < 3 ? "样本较少" : rateStdDev < 4 ? "发挥稳定" : rateStdDev <= 7.5 ? "正常波动" : "波动较大";
  const volatilityTone: "neutral" | "success" | "warning" =
    rates.length < 3 ? "neutral" : rateStdDev < 4 ? "success" : rateStdDev <= 7.5 ? "neutral" : "warning";

  const last = points[points.length - 1]?.bySubject[subject] ?? null;
  return {
    subject,
    count: rates.length,
    lastScore: last?.score ?? null,
    lastRate: last?.rate ?? null,
    averageScore: scores.length > 0 ? round1(scores.reduce((s, v) => s + v, 0) / scores.length) : null,
    averageRate: rates.length > 0 ? round1(meanRate) : null,
    bestScore: scores.length > 0 ? Math.max(...scores) : null,
    lowestScore: scores.length > 0 ? Math.min(...scores) : null,
    rateStdDev,
    volatilityLabel,
    volatilityTone,
    averageRankTopPercent:
      rankTops.length > 0 ? round1(rankTops.reduce((s, v) => s + v, 0) / rankTops.length) : null,
    averageAssignedDelta:
      assignedDeltas.length > 0
        ? round1(assignedDeltas.reduce((s, v) => s + v, 0) / assignedDeltas.length)
        : null,
    assignedSampleCount: assignedDeltas.length,
    recentThreeAverageRate:
      rates.length > 0 ? round1(rates.slice(-3).reduce((s, v) => s + v, 0) / Math.min(3, rates.length)) : null,
  };
}

export interface GoalAllocationItem {
  subject: Subject;
  currentAverage: number;
  suggestedDelta: number;
  suggestedTarget: number;
  maxScore: number;
  targetScore: number | null;
}

export interface GoalAllocation {
  targetTotalScore: number;
  baselineLabel: string;
  baselineTotal: number;
  gap: number;
  surplus: boolean;
  allocations: GoalAllocationItem[];
}

/** Distribute a target-total gap into achievable per-subject increments (sum conservation + maxScore caps). */
export function computeGoalAllocation(
  profile: ExamProfile | null,
  series: readonly ExamPoint[],
): GoalAllocation | null {
  if (!profile || series.length === 0) return null;
  const completePoints = series.filter((point) => point.isFullSelection);
  const pool = completePoints.length > 0 ? completePoints : series;
  const recent = pool.slice(-3);
  const baselineTotal = round1(recent.reduce((sum, point) => sum + point.totalScore, 0) / recent.length);
  const targetTotalScore = profile.targetTotalScore;
  const gap = round1(targetTotalScore - baselineTotal);
  const subjects = profile.subjects;

  const currentAverages = new Map<Subject, { score: number; maxScore: number }>();
  for (const subject of subjects) {
    const samples = recent
      .map((point) => point.bySubject[subject])
      .filter((item): item is SubjectPoint => item !== undefined);
    const fallbackMax = defaultMaxScoreForSubject(subject, { province: profile.province, mode: profile.mode });
    currentAverages.set(subject, {
      score: samples.length > 0 ? round1(samples.reduce((sum, s) => sum + s.score, 0) / samples.length) : 0,
      maxScore: samples[0]?.maxScore ?? fallbackMax,
    });
  }

  const explicitTarget = (subject: Subject): number | null =>
    profile.subjectTargets.find((item) => item.subject === subject)?.targetScore ?? null;

  // Priority by headroom to full marks and by explicit subject targets.
  const weights = subjects.map((subject) => {
    const info = currentAverages.get(subject)!;
    const explicit = explicitTarget(subject);
    if (explicit !== null && explicit > info.score) return Math.max(1, explicit - info.score);
    return Math.max(6, 100 - (info.score / info.maxScore) * 100);
  });

  const rawTargets = new Map<Subject, number>();
  if (gap > 0) {
    const intGap = Math.round(gap);
    const intWeights = weights.map((w) => Math.round(w * 100));
    const distributed = distributeMinutes(intGap, intWeights, 0, 150);
    subjects.forEach((subject, i) => {
      const info = currentAverages.get(subject)!;
      rawTargets.set(subject, info.score + (distributed[i] ?? 0));
    });
    // Water-filling cap pass so no suggested subject target exceeds its maxScore.
    for (let pass = 0; pass < 4; pass += 1) {
      let overflow = 0;
      const uncapped: Subject[] = [];
      for (const subject of subjects) {
        const info = currentAverages.get(subject)!;
        const target = rawTargets.get(subject) ?? info.score;
        if (target > info.maxScore) {
          overflow += target - info.maxScore;
          rawTargets.set(subject, info.maxScore);
        } else {
          uncapped.push(subject);
        }
      }
      if (overflow <= 0.01 || uncapped.length === 0) break;
      const extra = distributeMinutes(Math.round(overflow), uncapped.map((subject) => {
        const info = currentAverages.get(subject)!;
        return Math.max(1, Math.round((info.maxScore - (rawTargets.get(subject) ?? info.score)) * 10));
      }), 0, 150);
      uncapped.forEach((subject, i) => {
        rawTargets.set(subject, (rawTargets.get(subject) ?? 0) + (extra[i] ?? 0));
      });
    }
  }

  const allocations: GoalAllocationItem[] = subjects.map((subject) => {
    const info = currentAverages.get(subject)!;
    const suggestedTarget = round1(Math.min(info.maxScore, Math.max(info.score, rawTargets.get(subject) ?? info.score)));
    return {
      subject,
      currentAverage: info.score,
      suggestedDelta: round1(Math.max(0, suggestedTarget - info.score)),
      suggestedTarget,
      maxScore: info.maxScore,
      targetScore: explicitTarget(subject),
    };
  });

  return {
    targetTotalScore,
    baselineLabel: `近 ${recent.length} 次均分`,
    baselineTotal,
    gap: round1(Math.max(0, gap)),
    surplus: gap <= 0,
    allocations,
  };
}

export function sumFocusMinutesLastDays(
  sessions: readonly { subject: Subject; date: string; minutes: number }[],
  todayKey: string,
  days: number,
): Record<Subject, number> {
  const startKey = addDaysKey(todayKey, -(days - 1));
  const result = {} as Record<Subject, number>;
  for (const subject of SUBJECTS) result[subject] = 0;
  for (const session of sessions) {
    if (session.date >= startKey && session.date <= todayKey) {
      result[session.subject] = (result[session.subject] ?? 0) + session.minutes;
    }
  }
  return result;
}

export function sumFocusMinutesBetween(
  sessions: readonly { subject: Subject; date: string; minutes: number }[],
  startDate: string,
  endDate: string,
): Record<Subject, number> {
  const result = {} as Record<Subject, number>;
  for (const subject of SUBJECTS) result[subject] = 0;
  for (const session of sessions) {
    if (session.date >= startDate && session.date <= endDate) {
      result[session.subject] = (result[session.subject] ?? 0) + session.minutes;
    }
  }
  return result;
}

function csvEscape(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function examsToCsv(records: readonly ExamRecord[], profile: ExamProfile | null): string {
  const ordered = resolveOrderedSubjects(profile, records);
  const headers = [
    "日期", "考试名称", "类型", "范围", "总分", "满分", "得分率(%)",
    "年级排名", "年级人数", "年级前(%)", "班级排名", "班级人数", "市/联考排名",
    ...ordered.flatMap((subject) => [`${subject}计分`, `${subject}满分`, `${subject}原始分`, `${subject}排名`]),
    "复盘反思", "改进行动",
  ];
  const lines = sortExamsAscending(records).map((exam) => {
    const base = [
      exam.date,
      exam.name,
      EXAM_TYPE_META[exam.type],
      EXAM_SCOPE_META[exam.scope],
      round1(exam.scores.reduce((sum, item) => sum + item.score, 0)),
      exam.scores.reduce((sum, item) => sum + item.maxScore, 0),
      exam.scores.length > 0
        ? round1((exam.scores.reduce((sum, item) => sum + item.score, 0) / exam.scores.reduce((sum, item) => sum + item.maxScore, 0)) * 100)
        : "",
      exam.gradeRank ?? "",
      exam.gradeParticipants ?? "",
      topPercent(exam.gradeRank, exam.gradeParticipants) ?? "",
      exam.classRank ?? "",
      exam.classParticipants ?? "",
      exam.cityRank ?? "",
    ];
    const subjectCells = ordered.flatMap((subject) => {
      const entry = exam.scores.find((item) => item.subject === subject);
      return entry ? [entry.score, entry.maxScore, entry.rawScore ?? "", entry.gradeRank ?? ""] : ["", "", "", ""];
    });
    const actions = exam.nextActions
      .map((action) => `[${action.done ? "已完成" : "待完成"}] ${action.text}`)
      .join("；");
    return [...base, ...subjectCells, exam.reflection, actions].map(csvEscape).join(",");
  });
  // UTF-8 BOM so Excel opens Chinese characters without mojibake.
  return `\uFEFF${[headers.map(csvEscape).join(","), ...lines].join("\r\n")}`;
}

function describeDefaultProfileForDemo(mode: GaokaoMode, province: string, ruleId: ExamProfile["assignmentRuleId"]): ExamProfile {
  const stamp = "2026-01-01T00:00:00.000Z";
  const subjects: Subject[] = ["语文", "数学", "英语", "物理", "化学", "生物"];
  return {
    province,
    mode,
    assignmentRuleId: ruleId,
    subjects,
    electiveSubjects: ["物理", "化学", "生物"],
    primaryElective: mode === "3+1+2" ? "物理" : null,
    targetTotalScore: 600,
    subjectTargets: [],
    specialLine: null,
    undergraduateLine: null,
    updatedAt: stamp,
  };
}

export function createDemoExamProfile(): ExamProfile {
  return describeDefaultProfileForDemo("3+1+2", "广东", "national-312");
}

/** Deterministic demo dataset for explicit preview only (isDemo: true, never auto-inserted). */
export function createDemoExamRecords(
  referenceDate: Date = new Date(),
  profile: ExamProfile | null = null,
): ExamRecord[] {
  const effectiveProfile = profile ?? createDemoExamProfile();
  const subjects = effectiveProfile.subjects;
  const mode = effectiveProfile.mode;
  const province = effectiveProfile.province;
  const rule = getAssignmentRule(effectiveProfile.assignmentRuleId);
  const isShanghai = province === "上海" && mode === "3+3";
  const maxTotal = isShanghai ? 660 : 750;

  const meta: { offset: number; name: string; type: ExamRecord["type"]; scope: ExamRecord["scope"]; factor: number }[] = [
    { offset: -126, name: "高二下学期 10 月月考", type: "monthly", scope: "school", factor: 0 },
    { offset: -105, name: "11 月期中联考", type: "midterm", scope: "joint", factor: 1 },
    { offset: -84, name: "12 月限时检测", type: "quiz", scope: "school", factor: 2 },
    { offset: -63, name: "期末统考", type: "final", scope: "city", factor: 3 },
    { offset: -42, name: "返校适应性考试", type: "mock", scope: "school", factor: 4 },
    { offset: -21, name: "三月多校联考", type: "joint", scope: "joint", factor: 5 },
    { offset: -5, name: "四月质量监测", type: "mock", scope: "city", factor: 6 },
  ];

  // Hand-tuned trajectories for a 6-subject profile (normalized by score rate where profiles differ).
  const trajectoryBySubject: Partial<Record<Subject, number[]>> = {
    语文: [108, 111, 109, 114, 112, 116, 118],
    数学: [94, 103, 98, 110, 106, 117, 122],
    英语: [112, 109, 115, 118, 121, 119, 124],
  };
  const electiveTrajectories: number[][] = [
    [64, 69, 66, 74, 71, 79, 83], // primary (physics/history)
    [62, 68, 65, 72, 76, 74, 81], // secondary 1
    [70, 66, 73, 75, 78, 82, 84], // secondary 2
  ];

  return meta.map((item, examIndex) => {
    const date = addDaysKey(toDateKey(referenceDate), item.offset);
    const stamp = `${date}T10:00:00.000Z`;
    const scores: ExamSubjectScore[] = subjects.map((subject) => {
      const isCore = (CORE_SUBJECTS as readonly Subject[]).includes(subject);
      const maxScore = defaultMaxScoreForSubject(subject, { province, mode });
      const isElectiveScored = !isCore && !(subject === effectiveProfile.primaryElective && mode === "3+1+2");
      const elecIdx = effectiveProfile.electiveSubjects.indexOf(subject);
      const jitter = ((examIndex * 7 + subject.charCodeAt(0)) % 5) - 2;
      const rawBase = isCore
        ? trajectoryBySubject[subject]![examIndex]!
        : electiveTrajectories[Math.max(0, elecIdx)]![examIndex]!;

      let score: number;
      let rawScore: number | null = null;
      if (isElectiveScored) {
        const rawPaper = Math.max(25, Math.min(98, Math.round(rawBase + jitter * 1.5)));
        const topPct = Math.max(4, 26 - item.factor * 2.4 + elecIdx * 2.5 + jitter * 0.6);
        const cohort = 30000;
        const subjectRank = Math.max(1, Math.round((topPct / 100) * cohort));
        const assignment = computeGradeAssignment(rule.id, {
          rawScore: rawPaper,
          rank: subjectRank,
          participants: cohort,
        });
        score = Math.min(maxScore, assignment.score);
        rawScore = rawPaper;
      } else {
        score = Math.max(0, Math.min(maxScore, Math.round(rawBase * (maxScore / (isCore ? 150 : 100)) + jitter)));
      }

      const rankBase = Math.round(540 - item.factor * 48 + (isCore ? 0 : elecIdx * 18) + jitter * 6);
      return {
        subject,
        score,
        rawScore,
        maxScore,
        gradeRank: Math.max(18, rankBase),
        participants: null,
        reasons:
          subject === "数学" && examIndex % 2 === 0
            ? ["calculation", "time"]
            : subject === "物理" || subject === "化学"
              ? [examIndex % 2 === 0 ? "concept" : "method"]
              : examIndex % 3 === 0
                ? ["reading"]
                : [],
        note:
          subject === "数学" && examIndex < 3
            ? "解析几何第二问用时过长"
            : subject === "物理" && examIndex % 2 === 1
              ? "电磁感应综合题模型判断不清"
              : "",
      };
    });

    const gradeParticipants = 860;
    const gradeRank = Math.round(486 - item.factor * 41 - (item.factor === 2 ? -24 : 0));
    const classRank = Math.max(3, Math.round(18 - item.factor * 1.7));

    const reflections = [
      "本次数学压轴题前耗时偏长，导致填空后两道检查不充分；物理电磁感应模型仍停留在套公式，条件变化后找不到加速度关系。",
      "联考数学难度上升但排名反而前进了 64 名，说明中档题得分率比死磕最后一问更关键。英语完形错 4 个主要是熟词僻义没复习到。",
      "周测满分 100 分的科目节奏正常，但选考赋分优势不稳定。语文文言文实词翻译漏点，后续按每日 2 篇实词打卡补齐。",
      "期末总分创阶段新高，年级排名进入前 40%。主要收益来自数学解答题规范书写和英语续写卷面；语文现代文阅读 II 仍需控制答题字数。",
      "返校后状态略紧，物理多选题犹豫改错两道，化学工业流程题试剂作用表述不规范。需要把错题重做做扎实而不是继续刷新题。",
      "三月联考数学导数讨论漏掉定义域，丢掉关键 6 分。物理时间分配改善明显，计算题前两问完整拿下。",
      "四月监测总分稳步抬升，年级排名前 30%。当前主要短板转为化学工艺流程与数学选择填空压轴的速度平衡。",
    ];

    const nextActions = [
      { id: `demo-act-${examIndex}-1`, text: "整理本次数学失分题，重做导数与解析几何错题各 3 道", done: examIndex < 5, subject: "数学" as Subject, taskId: null },
      { id: `demo-act-${examIndex}-2`, text: "完成 2 次物理电磁感应 40 分钟限时训练并订正", done: examIndex % 2 === 0, subject: subjects.includes("物理") ? "物理" as Subject : subjects[3]!, taskId: null },
      { id: `demo-act-${examIndex}-3`, text: "复盘本次考试各科时间分配，更新下阶段限时策略", done: examIndex % 3 === 0, subject: null, taskId: null },
    ];

    return {
      id: `demo-exam-${examIndex + 1}`,
      name: item.name,
      date,
      type: item.type,
      scope: item.scope,
      maxTotalScore: maxTotal,
      scores,
      gradeRank,
      gradeParticipants,
      classRank,
      classParticipants: 52,
      cityRank: item.scope === "city" ? gradeRank * 11 : null,
      reflection: reflections[examIndex] ?? "",
      nextActions,
      isDemo: true,
      createdAt: stamp,
      updatedAt: stamp,
    };
  });
}
