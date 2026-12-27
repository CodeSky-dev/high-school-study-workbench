import { addDaysKey, formatTimer } from "./date";
import { distributeMinutes } from "./decompose";
import type { PacePlan, PaceRecordSection, PaceSection, Subject, Task } from "./schemas";

export type ExamTemplate = Omit<PacePlan, "id" | "createdAt" | "updatedAt" | "targetRate"> & {
  templateId: string;
};

export const EXAM_TEMPLATES: readonly ExamTemplate[] = [
  {
    templateId: "math-new-gaokao",
    name: "新高考数学标准卷",
    subject: "数学",
    durationMinutes: 120,
    totalScore: 150,
    sections: [
      { id: "choice-single", name: "单项选择题", score: 40, minutes: 20, stopMinutes: 24 },
      { id: "choice-multi", name: "多项选择题", score: 18, minutes: 15, stopMinutes: 18 },
      { id: "blank", name: "填空题", score: 15, minutes: 12, stopMinutes: 15 },
      { id: "solve-a", name: "解答题前 3 题", score: 43, minutes: 38, stopMinutes: 45 },
      { id: "solve-b", name: "解答题后 2 题", score: 34, minutes: 25, stopMinutes: 30 },
      { id: "review", name: "填涂与全卷检查", score: 0, minutes: 10, stopMinutes: 10 },
    ],
  },
  {
    templateId: "physics-new-gaokao",
    name: "新高考物理 75 分钟卷",
    subject: "物理",
    durationMinutes: 75,
    totalScore: 100,
    sections: [
      { id: "single", name: "单项选择题", score: 28, minutes: 15, stopMinutes: 18 },
      { id: "multi", name: "多项选择题", score: 18, minutes: 10, stopMinutes: 13 },
      { id: "lab", name: "实验题", score: 14, minutes: 12, stopMinutes: 15 },
      { id: "calc", name: "计算题", score: 40, minutes: 30, stopMinutes: 36 },
      { id: "check", name: "机动检查", score: 0, minutes: 8, stopMinutes: 8 },
    ],
  },
  {
    templateId: "chinese-new-gaokao",
    name: "新高考语文标准卷",
    subject: "语文",
    durationMinutes: 150,
    totalScore: 150,
    sections: [
      { id: "modern-1", name: "现代文阅读 I", score: 19, minutes: 22, stopMinutes: 26 },
      { id: "modern-2", name: "现代文阅读 II", score: 16, minutes: 20, stopMinutes: 24 },
      { id: "classical", name: "文言文阅读", score: 20, minutes: 22, stopMinutes: 26 },
      { id: "poem", name: "诗歌鉴赏与默写", score: 15, minutes: 16, stopMinutes: 20 },
      { id: "language", name: "语言文字运用", score: 20, minutes: 20, stopMinutes: 24 },
      { id: "essay", name: "写作", score: 60, minutes: 50, stopMinutes: 60 },
    ],
  },
  {
    templateId: "english-new-gaokao",
    name: "高考英语标准卷",
    subject: "英语",
    durationMinutes: 120,
    totalScore: 150,
    sections: [
      { id: "listening", name: "听力", score: 30, minutes: 20, stopMinutes: 20 },
      { id: "reading", name: "阅读理解", score: 40, minutes: 32, stopMinutes: 36 },
      { id: "cloze", name: "七选五与完形", score: 25, minutes: 20, stopMinutes: 24 },
      { id: "grammar", name: "语法填空", score: 15, minutes: 8, stopMinutes: 10 },
      { id: "writing-a", name: "应用文写作", score: 15, minutes: 18, stopMinutes: 22 },
      { id: "writing-b", name: "读后续写", score: 25, minutes: 22, stopMinutes: 26 },
    ],
  },
  {
    templateId: "elective-generic-75",
    name: "选考科目通用 75 分钟卷",
    subject: "化学",
    durationMinutes: 75,
    totalScore: 100,
    sections: [
      { id: "choice", name: "选择题", score: 45, minutes: 25, stopMinutes: 30 },
      { id: "subjective-a", name: "非选择题（一）", score: 25, minutes: 20, stopMinutes: 24 },
      { id: "subjective-b", name: "非选择题（二）", score: 30, minutes: 24, stopMinutes: 29 },
      { id: "buffer", name: "机动检查", score: 0, minutes: 6, stopMinutes: 6 },
    ],
  },
] as const;

export function templateToPacePlan(template: ExamTemplate, nowIso: string, subject?: Subject): PacePlan {
  return {
    id: template.templateId,
    name: template.name,
    subject: subject ?? template.subject,
    durationMinutes: template.durationMinutes,
    totalScore: template.totalScore,
    targetRate: 0.8,
    sections: template.sections.map((section) => ({ ...section })),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export interface PaceSummary {
  allocatedMinutes: number;
  remainingMinutes: number;
  totalSectionScore: number;
  scoreDiff: number;
  expectedScore: number;
  errors: string[];
  warnings: string[];
}

export function summarizePacePlan(
  plan: Pick<PacePlan, "durationMinutes" | "totalScore" | "sections" | "targetRate">,
): PaceSummary {
  const allocatedMinutes = plan.sections.reduce((sum, s) => sum + s.minutes, 0);
  const totalSectionScore = plan.sections.reduce((sum, s) => sum + s.score, 0);
  const remainingMinutes = plan.durationMinutes - allocatedMinutes;
  const scoreDiff = plan.totalScore - totalSectionScore;
  const rawExpected = plan.sections.reduce((sum, s) => sum + s.score * plan.targetRate, 0);
  const expectedScore = Math.min(plan.totalScore, Math.max(0, Math.round(rawExpected * 10) / 10));

  const errors: string[] = [];
  const warnings: string[] = [];
  if (allocatedMinutes > plan.durationMinutes) {
    errors.push(`各板块用时合计 ${allocatedMinutes} 分钟，超出考试时长 ${allocatedMinutes - plan.durationMinutes} 分钟`);
  }
  for (const section of plan.sections) {
    if (section.stopMinutes < section.minutes) {
      errors.push(`「${section.name}」的超时提醒线（${section.stopMinutes} 分）不能小于计划用时（${section.minutes} 分）`);
    }
  }
  if (scoreDiff !== 0) {
    warnings.push(scoreDiff > 0 ? `板块分值合计比总分少 ${scoreDiff} 分` : `板块分值合计比总分多 ${Math.abs(scoreDiff)} 分`);
  }
  if (remainingMinutes > 0 && remainingMinutes < 5 && !errors.length) {
    warnings.push(`机动时间仅剩 ${remainingMinutes} 分钟，建议预留 5 分钟以上检查填涂`);
  }
  return { allocatedMinutes, remainingMinutes, totalSectionScore, scoreDiff, expectedScore, errors, warnings };
}

/** Scale section minutes proportionally so their sum equals durationMinutes exactly. */
export function rebalancePaceSections(sections: readonly PaceSection[], durationMinutes: number): PaceSection[] {
  if (sections.length === 0) return [];
  const weights = sections.map((s) => s.minutes);
  const minutesList = distributeMinutes(durationMinutes, weights, 2, durationMinutes);
  return sections.map((section, index) => {
    const minutes = minutesList[index] ?? 2;
    return {
      ...section,
      minutes,
      stopMinutes: Math.max(minutes, Math.round((section.stopMinutes / Math.max(1, section.minutes)) * minutes)),
    };
  });
}

export interface PaceSectionResultInput {
  sectionId: string;
  actualSeconds: number;
  skipped: boolean;
}

export interface PaceSectionReport extends PaceRecordSection {
  diffSeconds: number;
  overStop: boolean;
  earnedScore: number;
}

/** Estimate earned score from pace discipline, target accuracy and early skips. */
export function computeSectionEarnedScore(
  section: Pick<PaceSection, "score" | "minutes" | "stopMinutes">,
  result: Pick<PaceSectionResultInput, "actualSeconds" | "skipped">,
  targetRate: number,
): number {
  const plannedSeconds = section.minutes * 60;
  const ratio = plannedSeconds > 0 ? result.actualSeconds / plannedSeconds : 0;
  let factor = 1;
  if (result.skipped && ratio < 0.35) factor = 0.35;
  else if (result.actualSeconds > section.stopMinutes * 60) factor = 0.72;
  else if (ratio > 1.2) factor = 0.86;
  else if (result.skipped) factor = 0.7;
  return Math.round(section.score * targetRate * factor * 10) / 10;
}

export function buildPaceSectionReports(
  sections: readonly PaceSection[],
  results: readonly PaceSectionResultInput[],
  targetRate: number,
): PaceSectionReport[] {
  const resultMap = new Map(results.map((r) => [r.sectionId, r]));
  return sections.map((section) => {
    const result = resultMap.get(section.id);
    const actualSeconds = Math.max(0, Math.round(result?.actualSeconds ?? 0));
    const skipped = result?.skipped ?? true;
    return {
      sectionId: section.id,
      name: section.name,
      plannedMinutes: section.minutes,
      actualSeconds,
      skipped,
      diffSeconds: actualSeconds - section.minutes * 60,
      overStop: actualSeconds > section.stopMinutes * 60,
      earnedScore: computeSectionEarnedScore(section, { actualSeconds, skipped }, targetRate),
    };
  });
}

export function paceReportsToRecordFields(
  plan: Pick<PacePlan, "id" | "name" | "subject" | "durationMinutes" | "totalScore">,
  reports: readonly PaceSectionReport[],
  dateKey: string,
) {
  const estimatedScore = Math.min(plan.totalScore, Math.round(reports.reduce((sum, r) => sum + r.earnedScore, 0) * 10) / 10);
  const overCount = reports.filter((r) => r.actualSeconds > r.plannedMinutes * 60).length;
  return {
    planId: plan.id,
    planName: plan.name,
    subject: plan.subject,
    date: dateKey,
    plannedMinutes: plan.durationMinutes,
    actualSeconds: reports.reduce((sum, r) => sum + r.actualSeconds, 0),
    estimatedScore,
    totalScore: plan.totalScore,
    overCount,
    sections: reports.map(({ sectionId, name, plannedMinutes, actualSeconds, skipped }) => ({
      sectionId, name, plannedMinutes, actualSeconds, skipped,
    })),
  };
}

export function buildPaceAdvice(reports: readonly PaceSectionReport[]): string[] {
  const tips: string[] = [];
  for (const report of reports) {
    const plannedSec = report.plannedMinutes * 60;
    if (report.skipped && report.actualSeconds < plannedSec * 0.3) {
      tips.push(`「${report.name}」提前跳过（用时 ${formatTimer(report.actualSeconds)}），复盘时检查是知识点缺口还是时间预估过紧。`);
    } else if (report.diffSeconds > 120) {
      tips.push(`「${report.name}」超出计划 ${formatTimer(report.diffSeconds)}，下次在 ${report.plannedMinutes} 分钟处设置强制止损提醒。`);
    } else if (report.diffSeconds < -180 && !report.skipped) {
      tips.push(`「${report.name}」比计划节省 ${formatTimer(-report.diffSeconds)}，可将部分富余时间挪给后面的长解答题。`);
    }
  }
  if (tips.length === 0) tips.push("各板块用时与计划基本一致，保持当前节奏并在下一次演练中微调提醒线。");
  return tips.slice(0, 4);
}

export type PaceTrainingTaskDraft = Pick<
  Task,
  "title" | "subject" | "priority" | "kind" | "dueDate" | "estimatedPomodoros" | "notes"
>;

/** Turn the worst 1–3 over-time or skipped blocks into concrete targeted tasks. */
export function paceReportsToTrainingTasks(
  plan: Pick<PacePlan, "subject">,
  reports: readonly PaceSectionReport[],
  todayKey: string,
): PaceTrainingTaskDraft[] {
  return [...reports]
    .filter((r) => r.actualSeconds > r.plannedMinutes * 60 || r.skipped)
    .sort((a, b) => (b.actualSeconds > b.plannedMinutes * 60 ? 1 : 0) - (a.actualSeconds > a.plannedMinutes * 60 ? 1 : 0) || b.diffSeconds - a.diffSeconds)
    .slice(0, 3)
    .map((report, index) => {
      const isOverTime = report.actualSeconds > report.plannedMinutes * 60;
      return {
        title: (isOverTime
          ? `限时专项：${report.name} 控制在 ${report.plannedMinutes} 分钟内`
          : `专项补练：${report.name}（演练跳过板块）`).slice(0, 120),
        subject: plan.subject,
        priority: index === 0 ? "high" : "medium",
        kind: isOverTime ? "paper" : "review",
        dueDate: addDaysKey(todayKey, Math.min(6, index * 2 + 1)),
        estimatedPomodoros: Math.max(1, Math.min(8, Math.round(report.plannedMinutes / 25))),
        notes: (isOverTime
          ? `来自配时训练记录：本板块计划 ${report.plannedMinutes} 分钟，实际用时 ${formatTimer(report.actualSeconds)}（超出 ${formatTimer(report.diffSeconds)}）。练习时开启倒计时并到点立即停笔。`
          : `来自配时训练记录：本板块在演练中被跳过，仅用时 ${formatTimer(report.actualSeconds)}（计划 ${report.plannedMinutes} 分钟）。针对跳过原因做一次专项补练。`),
      };
    });
}
