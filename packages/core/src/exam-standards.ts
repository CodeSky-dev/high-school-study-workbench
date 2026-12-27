import type { AssignmentRuleId, GaokaoMode, Subject } from "./schemas";

export const GAOKAO_MODES = ["3+1+2", "3+3"] as const;

export const CORE_SUBJECTS: readonly Subject[] = ["语文", "数学", "英语"];
export const PRIMARY_ELECTIVE_SUBJECTS: readonly Subject[] = ["物理", "历史"];
export const SECONDARY_ELECTIVE_SUBJECTS: readonly Subject[] = ["化学", "生物", "政治", "地理"];
export const THREE_THREE_ELECTIVE_SUBJECTS: readonly Subject[] = ["物理", "化学", "生物", "政治", "历史", "地理"];

export const ASSIGNMENT_RULE_IDS = [
  "national-312",
  "beijing",
  "tianjin",
  "shanghai",
  "zhejiang",
  "shandong",
] as const;

export interface AssignmentBand {
  label: string;
  /** Integer share of test-takers in this band, 0–100. Integer storage avoids float drift. */
  percent: number;
  /** Assigned score lower bound T1 (equals T2 for fixed-score rules). */
  low: number;
  /** Assigned score upper bound T2. */
  high: number;
}

export interface GradeAssignmentRule {
  id: AssignmentRuleId;
  name: string;
  shortName: string;
  /** `fixed`: every student in a band gets band.high. `linear`: proportional conversion inside [low, high]. */
  kind: "fixed" | "linear";
  minScore: number;
  maxScore: number;
  bands: AssignmentBand[];
  summary: string;
  sourceNote: string;
}

function buildStepBands(labels: string[], scores: number[]): AssignmentBand[] {
  return labels.map((label, i) => ({ label, percent: 0, low: scores[i]!, high: scores[i]! }));
}

function assignPercents(bands: AssignmentBand[], percents: number[]): AssignmentBand[] {
  return bands.map((band, i) => ({ ...band, percent: percents[i]! }));
}

const BJ_LABELS = [
  "A1", "A2", "A3", "A4", "A5",
  "B1", "B2", "B3", "B4", "B5",
  "C1", "C2", "C3", "C4", "C5",
  "D1", "D2", "D3", "D4", "D5",
  "E",
];
const BJ_PERCENTS = [
  1, 2, 3, 4, 5,
  7, 8, 9, 8, 8,
  7, 6, 6, 6, 5,
  4, 4, 3, 2, 1,
  1,
];

const TJ_LABELS = [
  "A5", "A4", "A3", "A2", "A",
  "B5", "B4", "B3", "B2", "B",
  "C5", "C4", "C3", "C2", "C",
  "D5", "D4", "D3", "D2", "D",
  "E",
];
const TJ_PERCENTS = [
  2, 3, 4, 5, 6,
  7, 7, 7, 7, 7,
  6, 6, 6, 6, 6,
  5, 4, 3, 1, 1,
  1,
];

const SH_LABELS = ["A+", "A", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "E"];
const SH_PERCENTS = [5, 10, 10, 10, 10, 10, 10, 10, 10, 10, 5];

const ZJ_PERCENTS = [3, 3, 4, 5, 6, 7, 8, 7, 7, 7, 7, 7, 7, 6, 5, 4, 3, 2, 1, 1];
const ZJ_BANDS: AssignmentBand[] = ZJ_PERCENTS.map((percent, index) => {
  const high = index === 0 ? 100 : 96 - 3 * (index - 1);
  const low = index === 0 ? 97 : high - 2;
  return { label: `第${index + 1}区间`, percent, low, high };
});

export const GRADE_ASSIGNMENT_RULES: Record<AssignmentRuleId, GradeAssignmentRule> = {
  "national-312": {
    id: "national-312",
    name: "3+1+2 通用五等级（30–100 分）",
    shortName: "通用五等级",
    kind: "linear",
    minScore: 30,
    maxScore: 100,
    bands: [
      { label: "A", percent: 15, low: 86, high: 100 },
      { label: "B", percent: 35, low: 71, high: 85 },
      { label: "C", percent: 35, low: 56, high: 70 },
      { label: "D", percent: 13, low: 41, high: 55 },
      { label: "E", percent: 2, low: 30, high: 40 },
    ],
    summary: "A 15% / B 35% / C 35% / D 13% / E 2%，赋分区间 100–86、85–71、70–56、55–41、40–30，区间内等比例转换并四舍五入。",
    sourceNote: "依据各省普通高中学业水平选择性考试科目等级赋分办法（3+1+2 再选科目通用规则）。",
  },
  beijing: {
    id: "beijing",
    name: "北京五等 21 级（40–100 分）",
    shortName: "北京 21 级",
    kind: "fixed",
    minScore: 40,
    maxScore: 100,
    bands: assignPercents(buildStepBands(BJ_LABELS, BJ_LABELS.map((_, i) => 100 - 3 * i)), BJ_PERCENTS),
    summary: "五等比例 15% / 40% / 30% / 14% / 1%，细分 21 级，按排名百分位直接对应固定赋分（100 起每级减 3 分至 40），级内同分。",
    sourceNote: "依据北京市普通高中学业水平等级性考试成绩赋分办法（5 等 21 级固定换分法）。",
  },
  tianjin: {
    id: "tianjin",
    name: "天津五等 21 级（40–100 分）",
    shortName: "天津 21 级",
    kind: "fixed",
    minScore: 40,
    maxScore: 100,
    bands: assignPercents(buildStepBands(TJ_LABELS, TJ_LABELS.map((_, i) => 100 - 3 * i)), TJ_PERCENTS),
    summary: "五等比例 20% / 35% / 30% / 14% / 1%，细化为 A5–A、B5–B、C5–C、D5–D、E 共 21 级固定赋分（100 至 40），级内同分。",
    sourceNote: "依据天津市普通高中学业水平等级性考试成绩等级赋分办法（5 等 21 级固定分值）。",
  },
  shanghai: {
    id: "shanghai",
    name: "上海五等 11 级（40–70 分）",
    shortName: "上海 11 级",
    kind: "fixed",
    minScore: 40,
    maxScore: 70,
    bands: assignPercents(
      buildStepBands(SH_LABELS, SH_LABELS.map((_, i) => 70 - 3 * i)),
      SH_PERCENTS,
    ),
    summary: "A+ 占前 5%（70 分），A 至 D 各档占 10%（依次 67 至 43 分），E 占后 5%（40 分），按排名直接对应固定等第分。",
    sourceNote: "依据上海市普通高中学业水平等级性考试成绩计入高考总成绩办法（卷面满分 100，等第分 40–70）。",
  },
  zhejiang: {
    id: "zhejiang",
    name: "浙江 20 个赋分区间（40–100 分）",
    shortName: "浙江 20 区间",
    kind: "linear",
    minScore: 40,
    maxScore: 100,
    bands: ZJ_BANDS,
    summary: "自 2022 年 1 月起划分为 20 个赋分区间（前 3% 合并首两档为 100–97，其后每档 3 分至 42–40），区间内等比例转换、四舍五入，分差 1 分。",
    sourceNote: "依据浙江省深化高考综合改革试点及 2021 年选考科目等级赋分调整公告（20 个赋分区间、一分一赋）。",
  },
  shandong: {
    id: "shandong",
    name: "山东五等 8 级（21–100 分）",
    shortName: "山东 8 等级",
    kind: "linear",
    minScore: 21,
    maxScore: 100,
    bands: [
      { label: "A", percent: 3, low: 91, high: 100 },
      { label: "B+", percent: 7, low: 81, high: 90 },
      { label: "B", percent: 16, low: 71, high: 80 },
      { label: "C+", percent: 24, low: 61, high: 70 },
      { label: "C", percent: 24, low: 51, high: 60 },
      { label: "D+", percent: 16, low: 41, high: 50 },
      { label: "D", percent: 7, low: 31, high: 40 },
      { label: "E", percent: 3, low: 21, high: 30 },
    ],
    summary: "A 3% / B+ 7% / B 16% / C+ 24% / C 24% / D+ 16% / D 7% / E 3%，对应转换到 91–100 至 21–30 八个区间，等比例转换四舍五入。",
    sourceNote: "依据山东省教育招生考试院现行等级考试科目计分规则（注：山东已公布 2029 年起拟调整为五等级 30–100 分制，届时可切换“通用五等级”规则）。",
  },
};

export function isAssignmentRuleId(value: string): value is AssignmentRuleId {
  return (ASSIGNMENT_RULE_IDS as readonly string[]).includes(value);
}

export function getAssignmentRule(id: AssignmentRuleId): GradeAssignmentRule {
  return GRADE_ASSIGNMENT_RULES[id] ?? GRADE_ASSIGNMENT_RULES["national-312"];
}

export interface ProvinceExamPreset {
  name: string;
  mode: GaokaoMode;
  ruleId: AssignmentRuleId;
  electiveMaxScore: number;
  note?: string;
}

const GAOKAO_3_1_2_PROVINCES = [
  "河北", "辽宁", "江苏", "福建", "湖北", "湖南", "广东", "重庆",
  "黑龙江", "甘肃", "吉林", "安徽", "江西", "贵州", "广西",
  "山西", "内蒙古", "河南", "四川", "云南", "陕西", "青海", "宁夏",
] as const;

const PROVINCE_ORDER = [
  "北京", "天津", "河北", "山西", "内蒙古",
  "辽宁", "吉林", "黑龙江",
  "上海", "江苏", "浙江", "安徽", "福建", "江西", "山东",
  "河南", "湖北", "湖南", "广东", "广西", "海南",
  "重庆", "四川", "贵州", "云南", "西藏",
  "陕西", "甘肃", "青海", "宁夏", "新疆",
] as const;

export const PROVINCE_EXAM_PRESETS: ProvinceExamPreset[] = PROVINCE_ORDER.map((name) => {
  if (name === "北京") {
    return { name, mode: "3+3", ruleId: "beijing", electiveMaxScore: 100, note: "选考 3 科按北京 5 等 21 级固定赋分，满分 100，总分 750。" };
  }
  if (name === "天津") {
    return { name, mode: "3+3", ruleId: "tianjin", electiveMaxScore: 100, note: "选考 3 科按天津 5 等 21 级固定赋分，满分 100，总分 750。" };
  }
  if (name === "上海") {
    return { name, mode: "3+3", ruleId: "shanghai", electiveMaxScore: 70, note: "选考单科赋分满分 70 分（40 分起赋），高考总分满分 660 分。" };
  }
  if (name === "浙江") {
    return { name, mode: "3+3", ruleId: "zhejiang", electiveMaxScore: 100, note: "选考按 20 个赋分区间一分一赋；浙江另设技术科目，如选考技术可按单科备注记录。" };
  }
  if (name === "山东") {
    return { name, mode: "3+3", ruleId: "shandong", electiveMaxScore: 100, note: "选考 3 科按山东 8 等级区间等比例赋分（21–100 分），总分 750 分。" };
  }
  if (name === "海南") {
    return { name, mode: "3+3", ruleId: "national-312", electiveMaxScore: 100, note: "海南正式录取采用标准分转换；校内跟踪可直接在“计分成绩”栏填写学校公布的标准分或赋分。" };
  }
  if ((GAOKAO_3_1_2_PROVINCES as readonly string[]).includes(name)) {
    return { name, mode: "3+1+2", ruleId: "national-312", electiveMaxScore: 100, note: "首选科目（物理/历史）原始分计入，再选 2 科按五等级赋分（30–100 分）计入，总分 750 分。" };
  }
  return { name, mode: "3+1+2", ruleId: "national-312", electiveMaxScore: 100, note: "请按学校实际执行的高考模式、试卷满分与计分方式核对后记录。" };
});

export function getProvincePreset(name: string): ProvinceExamPreset {
  return PROVINCE_EXAM_PRESETS.find((item) => item.name === name) ?? {
    name,
    mode: "3+1+2",
    ruleId: "national-312",
    electiveMaxScore: 100,
    note: "请按学校实际执行的计分方式填写各科满分与计分成绩。",
  };
}

export function defaultMaxScoreForSubject(
  subject: Subject,
  options: { province?: string; mode?: GaokaoMode } = {},
): number {
  if ((CORE_SUBJECTS as readonly Subject[]).includes(subject)) return 150;
  const province = options.province ?? "";
  const mode = options.mode ?? "3+1+2";
  if (province === "上海" && mode === "3+3") return 70;
  return 100;
}

export function subjectShortName(subject: Subject): string {
  switch (subject) {
    case "语文": return "语";
    case "数学": return "数";
    case "英语": return "英";
    case "物理": return "物";
    case "化学": return "化";
    case "生物": return "生";
    case "政治": return "政";
    case "历史": return "史";
    case "地理": return "地";
  }
}

/** Display label for the 6-subject combination, e.g. 物化生 or 物化地. */
export function describeSubjectCombination(subjects: readonly Subject[]): string {
  const elective = subjects.filter((subject) => !(CORE_SUBJECTS as readonly Subject[]).includes(subject));
  return elective.map(subjectShortName).join("") || "未选考";
}

export function validateSubjectSelection(
  mode: GaokaoMode,
  subjects: readonly Subject[],
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (subjects.length !== 6) {
    errors.push(`新高考须选择 6 科（当前已选 ${subjects.length} 科）`);
  }
  if (new Set(subjects).size !== subjects.length) {
    errors.push("所选科目存在重复");
  }
  for (const core of CORE_SUBJECTS) {
    if (!subjects.includes(core)) errors.push(`统考科目缺少${core}`);
  }
  const electives = subjects.filter((subject) => !(CORE_SUBJECTS as readonly Subject[]).includes(subject));
  if (mode === "3+1+2") {
    const primary = electives.filter((subject) => (PRIMARY_ELECTIVE_SUBJECTS as readonly Subject[]).includes(subject));
    if (primary.length !== 1) {
      errors.push("3+1+2 模式须在物理、历史中首选 1 科");
    }
    const secondary = electives.filter((subject) => (SECONDARY_ELECTIVE_SUBJECTS as readonly Subject[]).includes(subject));
    if (secondary.length !== 2) {
      errors.push("3+1+2 模式须在化学、生物、政治、地理中再选 2 科");
    }
  } else {
    const allowed = electives.filter((subject) => (THREE_THREE_ELECTIVE_SUBJECTS as readonly Subject[]).includes(subject));
    if (allowed.length !== 3 || electives.length !== 3) {
      errors.push("3+3 模式须在物理、化学、生物、政治、历史、地理中任选 3 科");
    }
  }
  return { valid: errors.length === 0, errors };
}

export interface SubjectCombinationOption {
  id: string;
  label: string;
  subjects: Subject[];
  primary: Subject | null;
  electives: Subject[];
  recommended?: boolean;
}

function combinationId(subjects: Subject[]): string {
  return subjects.join("-");
}

export function buildCombinationOptions(mode: GaokaoMode): SubjectCombinationOption[] {
  if (mode === "3+1+2") {
    const recommendedLabels = new Set(["物化生", "物化地", "史政地", "史政生"]);
    const result: SubjectCombinationOption[] = [];
    for (const primary of PRIMARY_ELECTIVE_SUBJECTS) {
      for (let i = 0; i < SECONDARY_ELECTIVE_SUBJECTS.length; i += 1) {
        for (let j = i + 1; j < SECONDARY_ELECTIVE_SUBJECTS.length; j += 1) {
          const secondaryA = SECONDARY_ELECTIVE_SUBJECTS[i]!;
          const secondaryB = SECONDARY_ELECTIVE_SUBJECTS[j]!;
          const electives: Subject[] = [primary, secondaryA, secondaryB];
          const subjects: Subject[] = [...CORE_SUBJECTS, ...electives];
          const label = describeSubjectCombination(subjects);
          result.push({
            id: combinationId(subjects),
            label,
            subjects,
            primary,
            electives,
            recommended: recommendedLabels.has(label),
          });
        }
      }
    }
    return result;
  }

  const pool = THREE_THREE_ELECTIVE_SUBJECTS;
  const recommendedLabels = new Set(["物化生", "物化地", "史政地", "物化政"]);
  const result: SubjectCombinationOption[] = [];
  for (let i = 0; i < pool.length; i += 1) {
    for (let j = i + 1; j < pool.length; j += 1) {
      for (let k = j + 1; k < pool.length; k += 1) {
        const electives: Subject[] = [pool[i]!, pool[j]!, pool[k]!];
        const subjects: Subject[] = [...CORE_SUBJECTS, ...electives];
        const label = describeSubjectCombination(subjects);
        result.push({
          id: combinationId(subjects),
          label,
          subjects,
          primary: null,
          electives,
          recommended: recommendedLabels.has(label),
        });
      }
    }
  }
  return result;
}

export interface GradeAssignmentInput {
  rawScore: number;
  rank?: number | null;
  participants?: number | null;
  /** Optional explicit 0-based band index (overrides rank-based lookup). */
  bandIndex?: number | null;
  /** Optional actual raw-score lower bound Y1 of the band (linear rules). */
  rawBandLow?: number | null;
  /** Optional actual raw-score upper bound Y2 of the band (linear rules). */
  rawBandHigh?: number | null;
}

export interface GradeAssignmentResult {
  score: number;
  bandIndex: number;
  bandLabel: string;
  bandPercent: number;
  bandRangeText: string;
  percentileTop: number | null;
  effectiveRawLow: number | null;
  effectiveRawHigh: number | null;
  estimatedInterval: boolean;
  formulaText: string;
  ruleId: AssignmentRuleId;
}

export function getCumulativePercents(rule: GradeAssignmentRule): number[] {
  let sum = 0;
  return rule.bands.map((band) => {
    sum += band.percent;
    return sum;
  });
}

/** Find band index from top percentile (`rank / participants * 100`, lower is better, boundary inclusive). */
export function findBandIndexByPercentile(rule: GradeAssignmentRule, percentileTop: number): number {
  const cumulative = getCumulativePercents(rule);
  for (let i = 0; i < cumulative.length; i += 1) {
    if (percentileTop <= cumulative[i]! + 1e-9) return i;
  }
  return rule.bands.length - 1;
}

/**
 * Compute gaokao grade-assigned score for a given provincial rule.
 * - `fixed` rules (BJ/TJ/SH): band determined by rank percentile or explicit bandIndex; score = fixed band value.
 * - `linear` rules (3+1+2 national, Zhejiang, Shandong): proportional conversion inside [Y1, Y2] → [T1, T2], rounded half-up.
 */
export function computeGradeAssignment(
  ruleId: AssignmentRuleId,
  input: GradeAssignmentInput,
): GradeAssignmentResult {
  const rule = getAssignmentRule(ruleId);
  const rawScore = Math.max(0, Math.min(100, input.rawScore));
  const validRank =
    input.rank != null &&
    Number.isFinite(input.rank) &&
    input.rank >= 1 &&
    input.participants != null &&
    Number.isFinite(input.participants) &&
    input.participants >= 1;
  const percentileTop = validRank
    ? Math.min(100, Math.round(((input.rank as number) / (input.participants as number)) * 10000) / 100)
    : null;

  let bandIndex: number;
  if (input.bandIndex != null && Number.isInteger(input.bandIndex) && input.bandIndex >= 0 && input.bandIndex < rule.bands.length) {
    bandIndex = input.bandIndex;
  } else if (percentileTop !== null) {
    bandIndex = findBandIndexByPercentile(rule, percentileTop);
  } else {
    bandIndex = Math.min(rule.bands.length - 1, 1);
  }

  const band = rule.bands[bandIndex]!;
  const bandRangeText =
    rule.kind === "fixed"
      ? `固定 ${band.high} 分`
      : `${band.low}–${band.high} 分`;

  if (rule.kind === "fixed") {
    return {
      score: band.high,
      bandIndex,
      bandLabel: band.label,
      bandPercent: band.percent,
      bandRangeText,
      percentileTop,
      effectiveRawLow: null,
      effectiveRawHigh: null,
      estimatedInterval: false,
      formulaText:
        percentileTop !== null
          ? `排名前 ${percentileTop}% 落在「${band.label}」级（占比 ${band.percent}%），按规则直接赋固定分 ${band.high} 分，级内不再换算。`
          : `手动指定「${band.label}」级（占比 ${band.percent}%），按规则直接赋固定分 ${band.high} 分，级内不再换算。`,
      ruleId,
    };
  }

  const hasCustomInterval =
    input.rawBandLow != null &&
    Number.isFinite(input.rawBandLow) &&
    input.rawBandHigh != null &&
    Number.isFinite(input.rawBandHigh) &&
    input.rawBandLow >= 0 &&
    input.rawBandHigh <= 100 &&
    input.rawBandLow <= input.rawBandHigh;

  const t1 = band.low;
  const t2 = band.high;
  const cumulative = getCumulativePercents(rule);

  let score: number;
  let y1: number | null = null;
  let y2: number | null = null;
  let formulaText: string;

  if (hasCustomInterval) {
    // Exact official proportional conversion with user-supplied Y1/Y2.
    y1 = input.rawBandLow as number;
    y2 = input.rawBandHigh as number;
    const clampedY = Math.min(y2, Math.max(y1, rawScore));
    const rawAssigned = y2 === y1 ? t2 : t1 + ((clampedY - y1) * (t2 - t1)) / (y2 - y1);
    score = Math.min(t2, Math.max(t1, Math.round(rawAssigned)));
    formulaText =
      `等级 ${band.label}：赋分区 [${t1}, ${t2}]，原始分区间 [${y1}, ${y2}]，` +
      `T = ${t1} + (${rawScore} − ${y1}) × ${t2 - t1} ÷ (${y2 - y1}) = ${rawAssigned.toFixed(2)}，四舍五入得 ${score} 分。`;
  } else if (percentileTop !== null) {
    // Rank-driven proportional estimate: (Y - Y1)/(Y2 - Y1) equals the candidate's relative
    // position inside the band (1 at band top, 0 at band bottom). Never center on rawScore,
    // which would cancel Y out and collapse every candidate in the band to the midpoint.
    const bandStartPercent = bandIndex === 0 ? 0 : cumulative[bandIndex - 1]!;
    const posFromTop = Math.min(1, Math.max(0, (percentileTop - bandStartPercent) / Math.max(1e-6, band.percent)));
    const rawAssigned = t2 - posFromTop * (t2 - t1);
    score = Math.min(t2, Math.max(t1, Math.round(rawAssigned)));
    // Construct a self-consistent reference raw interval around rawScore for UI prefill/inspection.
    const rawWidth = Math.max(8, Math.round((t2 - t1) * 1.2));
    const approxLow = Math.max(0, Math.min(100 - rawWidth, rawScore - (1 - posFromTop) * rawWidth));
    y1 = Math.round(approxLow * 10) / 10;
    y2 = Math.round((y1 + rawWidth) * 10) / 10;
    formulaText =
      `等级 ${band.label}（本级覆盖累计前 ${bandStartPercent}%–${cumulative[bandIndex]}%）：当前排名百分位为前 ${percentileTop}%，` +
      `按级内相对位次在赋分区 [${t1}, ${t2}] 等比例插值 T ≈ ${rawAssigned.toFixed(2)}，四舍五入估算得 ${score} 分` +
      `（折算参考原始分区间约 [${y1}, ${y2}]；实际 Y1/Y2 以考试机构公布为准，可手动填写精确换算）。`;
  } else {
    // No rank and no Y1/Y2: honest band-midpoint fallback, clearly labelled.
    const rawAssigned = (t1 + t2) / 2;
    score = Math.min(t2, Math.max(t1, Math.round(rawAssigned)));
    formulaText =
      `等级 ${band.label}：赋分区 [${t1}, ${t2}]，未提供单科排名百分位或原始分区间 Y1/Y2，` +
      `暂按等级中位赋分估算为 ${score} 分；补充单科排名或填写 Y1/Y2 后可进行级内等比例换算。`;
  }

  return {
    score,
    bandIndex,
    bandLabel: band.label,
    bandPercent: band.percent,
    bandRangeText,
    percentileTop,
    effectiveRawLow: y1,
    effectiveRawHigh: y2,
    estimatedInterval: !hasCustomInterval,
    formulaText,
    ruleId,
  };
}

/** Build cumulative boundary descriptors for the rule reference table. */
export function describeBandRankRanges(rule: GradeAssignmentRule): string[] {
  const cumulative = getCumulativePercents(rule);
  return rule.bands.map((band, index) => {
    const prev = index === 0 ? 0 : cumulative[index - 1]!;
    if (index === 0) return `前 ${band.percent}%`;
    return `${prev}% – ${cumulative[index]}%`;
  });
}
