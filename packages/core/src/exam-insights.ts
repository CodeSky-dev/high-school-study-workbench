import { formatShortDate } from "./date";
import {
  buildExamSeries,
  computeGoalAllocation,
  round1,
  sumFocusMinutesLastDays,
  summarizeSubjectStats,
  type ExamBaselineMode,
} from "./exam-analytics";
import { getAssignmentRule } from "./exam-standards";
import {
  EXAM_SCOPE_META,
  EXAM_TYPE_META,
  REASON_META,
  type ErrorReason,
  type ExamProfile,
  type ExamRecord,
  type FocusSession,
  type Subject,
  type TaskKind,
} from "./schemas";

export type ExamInsightCategory =
  | "trend"
  | "structure"
  | "ranking"
  | "assignment"
  | "stability"
  | "effort"
  | "goal"
  | "reason";

export type ExamInsightTone = "success" | "info" | "warning" | "critical";

export type ExamInsightAction =
  | { type: "create-task"; label: string; title: string; subject: Subject; taskKind: TaskKind; pomodoros: number }
  | { type: "decompose"; label: string; title: string; subject: Subject }
  | { type: "pace"; label: string; subject: Subject }
  | { type: "mistakes"; label: string; subject: Subject | null; examName: string | null }
  | { type: "view-exam"; label: string; examId: string }
  | { type: "view-subjects"; label: string }
  | { type: "view-trend"; label: string }
  | { type: "planner"; label: string };

export interface ExamInsightItem {
  id: string;
  category: ExamInsightCategory;
  tone: ExamInsightTone;
  priority: number;
  title: string;
  evidence: string[];
  suggestion: string;
  subject: Subject | null;
  action: ExamInsightAction | null;
  secondaryAction: ExamInsightAction | null;
}

export const INSIGHT_CATEGORY_META: Record<ExamInsightCategory, string> = {
  trend: "成绩趋势",
  structure: "六科结构",
  ranking: "排名位置",
  assignment: "等级赋分",
  stability: "发挥稳定性",
  effort: "投入产出",
  goal: "目标差距",
  reason: "失分原因",
};

export interface ExamInsightReport {
  items: ExamInsightItem[];
  readiness: {
    totalExams: number;
    fullSelectionExams: number;
    canCompare: boolean;
    message: string;
  };
  summary: {
    latestTotal: number | null;
    latestTotalMax: number | null;
    latestRate: number | null;
    latestDeltaTotal: number | null;
    latestGradeRank: number | null;
    latestDeltaGradeRank: number | null;
    averageRateLast3: number | null;
    strongestSubject: Subject | null;
    weakestSubject: Subject | null;
  };
}

function signed(value: number, unit = ""): string {
  const rounded = round1(value);
  if (Math.abs(rounded) < 0.05) return `0${unit}`;
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded)}${unit}`;
}

function absNum(value: number): number {
  return round1(Math.abs(value));
}

function taskAction(
  label: string,
  title: string,
  subject: Subject,
  pomodoros = 4,
  taskKind: TaskKind = "review",
): ExamInsightAction {
  return { type: "create-task", label, title, subject, taskKind, pomodoros };
}

export interface GenerateExamInsightsInput {
  records: readonly ExamRecord[];
  profile: ExamProfile | null;
  sessions: readonly FocusSession[];
  todayKey: string;
  baselineMode?: ExamBaselineMode;
  explicitBaselineId?: string | null;
}

export function generateExamInsights(input: GenerateExamInsightsInput): ExamInsightReport {
  const { records, profile, sessions, todayKey } = input;
  const baselineMode = input.baselineMode ?? "previous";
  const series = buildExamSeries(records, profile, {
    baselineMode,
    explicitBaselineId: input.explicitBaselineId ?? null,
  });
  const items: ExamInsightItem[] = [];
  const last = series[series.length - 1] ?? null;

  const completeSeries = series.filter((point) => point.isFullSelection);
  const comparableSeries = completeSeries.length >= 2 ? completeSeries : series;
  const lastComparable = comparableSeries[comparableSeries.length - 1] ?? null;

  // Average rate across recent (up to 3) comparable exams per subject.
  const recentPool = comparableSeries.slice(-3);
  const subjectRates = new Map<Subject, { rate: number; score: number; maxScore: number; count: number }>();
  const candidateSubjects = profile?.subjects ?? (last ? last.expectedSubjects : []);
  for (const subject of candidateSubjects) {
    const samples = recentPool
      .map((point) => point.bySubject[subject])
      .filter((entry): entry is NonNullable<typeof entry> => entry !== undefined);
    if (samples.length === 0) continue;
    subjectRates.set(subject, {
      rate: round1(samples.reduce((sum, s) => sum + s.rate, 0) / samples.length),
      score: round1(samples.reduce((sum, s) => sum + s.score, 0) / samples.length),
      maxScore: samples[0]!.maxScore,
      count: samples.length,
    });
  }

  const sortedByRate = [...subjectRates.entries()].sort((a, b) => a[1].rate - b[1].rate);
  const strongestEntry = sortedByRate[sortedByRate.length - 1] ?? null;
  const weakestEntry = sortedByRate[0] ?? null;
  const averageRateLast3 =
    subjectRates.size > 0
      ? round1([...subjectRates.values()].reduce((sum, item) => sum + item.rate, 0) / subjectRates.size)
      : null;

  // ── 1. Trend: consecutive rises / declines across comparable exams ─────────
  const trendSeries = completeSeries.length >= 2 ? completeSeries : series;
  if (trendSeries.length >= 3) {
    let direction: "up" | "down" | null = null;
    let steps = 0;
    for (let i = trendSeries.length - 1; i >= 1; i -= 1) {
      const diff = trendSeries[i]!.totalScore - trendSeries[i - 1]!.totalScore;
      const stepDir = diff > 0.05 ? "up" : diff < -0.05 ? "down" : null;
      if (stepDir === null) break;
      if (direction === null) {
        direction = stepDir;
        steps = 1;
      } else if (direction === stepDir) {
        steps += 1;
      } else {
        break;
      }
    }
    if (direction && steps >= 2) {
      const slice = trendSeries.slice(-(steps + 1));
      const net = round1(slice[slice.length - 1]!.totalScore - slice[0]!.totalScore);
      const sequenceText = slice.map((p) => `${p.totalScore}`).join(" → ");
      if (direction === "up") {
        items.push({
          id: "trend-streak-up",
          category: "trend",
          tone: "success",
          priority: 82,
          title: `总分连续 ${steps} 次上升，累计提高 ${absNum(net)} 分`,
          evidence: [
            `近 ${slice.length} 场可比考试总分：${sequenceText}`,
            slice[slice.length - 1]!.gradeRank !== null ? `最近年级排名：${slice[slice.length - 1]!.gradeRank} 名` : "尚未录入年级排名",
          ],
          suggestion: "上升势头已经形成，复盘这几次考试中重复得分的方法（如中档题正确率、时间分配），把有效做法固化为固定答题流程。",
          subject: null,
          action: { type: "view-trend", label: "查看总分走势" },
          secondaryAction: slice[slice.length - 1] ? { type: "view-exam", label: "查看最近复盘", examId: slice[slice.length - 1]!.exam.id } : null,
        });
      } else {
        items.push({
          id: "trend-streak-down",
          category: "trend",
          tone: "critical",
          priority: 98,
          title: `总分连续 ${steps} 次回落，累计下降 ${absNum(net)} 分`,
          evidence: [
            `近 ${slice.length} 场可比考试总分：${sequenceText}`,
            lastComparable?.sharedDeltaTotal !== null && lastComparable?.sharedDeltaTotal !== undefined
              ? `最近一次相对基准净变化 ${signed(lastComparable.sharedDeltaTotal, " 分")}（共同科目 ${lastComparable.sharedSubjectCount} 科）`
              : "部分考试存在缺考科目，建议同时核对得分率变化",
          ],
          suggestion: "连续回落时不宜盲目加大刷题量。优先对照最近 1–2 场失分清单，区分是知识模块漏洞（概念/方法）还是非知识性丢分（计算/审题/时间），先处理占比最高的一类。",
          subject: null,
          action: last ? { type: "view-exam", label: "复盘最近考试", examId: last.exam.id } : null,
          secondaryAction: { type: "mistakes", label: "查看错题本", subject: null, examName: null },
        });
      }
    }
  }

  // Single-step total change with total rate comparison (robust to full-mark differences).
  if (lastComparable?.baseline) {
    const baseRate =
      lastComparable.baseline.scores.reduce((sum, s) => sum + s.score, 0) /
      Math.max(1, lastComparable.baseline.scores.reduce((sum, s) => sum + s.maxScore, 0)) *
      100;
    const rateDelta = round1(lastComparable.totalRate - baseRate);
    if (Math.abs(lastComparable.deltaTotal ?? 0) >= 10 || Math.abs(rateDelta) >= 2) {
      const isUp = (lastComparable.deltaTotal ?? 0) > 0;
      items.push({
        id: "trend-single-step",
        category: "trend",
        tone: isUp ? "success" : "warning",
        priority: isUp ? 68 : 86,
        title: `最近一场总分较基准${isUp ? "提高" : "下降"} ${absNum(lastComparable.deltaTotal ?? 0)} 分（得分率 ${signed(rateDelta, " 个百分点")}）`,
        evidence: [
          `${lastComparable.exam.name}：${lastComparable.totalScore} / ${lastComparable.totalMaxScore} 分（已录 ${lastComparable.subjectCount} 科）`,
          `基准考试 ${lastComparable.baseline.name}：${round1(lastComparable.baseline.scores.reduce((sum, s) => sum + s.score, 0))} 分，得分率 ${round1(baseRate)}%`,
          lastComparable.missingSubjects.length > 0 ? `本场未录入：${lastComparable.missingSubjects.join("、")}` : "六科成绩完整",
        ],
        suggestion: isUp
          ? "核对增量主要来自哪几个科目（见六科涨跌贡献图），确认提升来自稳定的模块掌握而非单次试题偏易。"
          : "先查看下方涨跌归因瀑布，定位拖累最大的科目；若得分率同样下降，说明不是单纯试卷变难，需要针对性回补。",
        subject: null,
        action: { type: "view-exam", label: "打开本场复盘", examId: lastComparable.exam.id },
        secondaryAction: null,
      });
    }
  }

  // ── 2. Structure: score-change contribution bridge ─────────────────────────
  if (last?.baseline) {
    const shared = last.subjects.filter((item) => item.inBaseline && item.deltaScore !== null);
    const sortedByDelta = [...shared].sort((a, b) => (a.deltaScore ?? 0) - (b.deltaScore ?? 0));
    const biggestDrag = sortedByDelta[0] ?? null;
    const biggestGain = [...shared].sort((a, b) => (b.deltaScore ?? 0) - (a.deltaScore ?? 0))[0] ?? null;
    const totalPositive = shared.reduce((sum, item) => sum + Math.max(0, item.deltaScore ?? 0), 0);
    const totalNegative = shared.reduce((sum, item) => sum + Math.min(0, item.deltaScore ?? 0), 0);

    if (biggestDrag && (biggestDrag.deltaScore ?? 0) <= -5) {
      const dragAbs = absNum(biggestDrag.deltaScore ?? 0);
      const shareText =
        totalNegative < 0
          ? `占全部下滑科目失分合计（${absNum(totalNegative)} 分）的 ${Math.round((dragAbs / absNum(totalNegative)) * 100)}%`
          : "是本次唯一下滑的主要科目";
      const offsetText =
        totalPositive > 0 ? `抵消了其他科目进步总量（+${absNum(totalPositive)} 分）中的 ${Math.round((dragAbs / totalPositive) * 100)}%` : "其余科目同步承压";
      items.push({
        id: `drag-${biggestDrag.subject}`,
        category: "structure",
        tone: (biggestDrag.deltaScore ?? 0) <= -12 ? "critical" : "warning",
        priority: 92,
        title: `${biggestDrag.subject}是本场最大失分来源（${signed(biggestDrag.deltaScore ?? 0, " 分")}）`,
        evidence: [
          `${biggestDrag.subject}得分 ${biggestDrag.score} / ${biggestDrag.maxScore}，较基准变化 ${signed(biggestDrag.deltaScore ?? 0, " 分")}（得分率 ${signed(biggestDrag.deltaRate ?? 0, " 个百分点")}）`,
          `${shareText}；${offsetText}`,
          biggestGain && (biggestGain.deltaScore ?? 0) > 0
            ? `同期进步最大科目为 ${biggestGain.subject}（${signed(biggestGain.deltaScore ?? 0, " 分")}）`
            : "其余共同科目无明显正增长科目",
        ],
        suggestion: `本周给 ${biggestDrag.subject} 安排 2 次聚焦失分模块的专项复盘：先重做本场错题并写清错因，再做一组同类中档题限时训练检验是否真正掌握。`,
        subject: biggestDrag.subject,
        action: taskAction(`生成${biggestDrag.subject}补强任务`, `${biggestDrag.subject}本次失分专题订正与同类题巩固`, biggestDrag.subject, 4, "review"),
        secondaryAction: {
          type: "decompose",
          label: "拆解补强步骤",
          title: `${biggestDrag.subject}失分模块订正与专项训练`,
          subject: biggestDrag.subject,
        },
      });
    }

    if (biggestGain && (biggestGain.deltaScore ?? 0) >= 8) {
      items.push({
        id: `gain-${biggestGain.subject}`,
        category: "structure",
        tone: "success",
        priority: 60,
        title: `${biggestGain.subject}贡献主要增量（${signed(biggestGain.deltaScore ?? 0, " 分")}）`,
        evidence: [
          `${biggestGain.subject}由 ${round1(biggestGain.score - (biggestGain.deltaScore ?? 0))} 分提升至 ${biggestGain.score} 分`,
          totalPositive > 0 ? `占本次各上升科目增量合计的 ${Math.round(((biggestGain.deltaScore ?? 0) / totalPositive) * 100)}%` : "是本场唯一明显进步的科目",
        ],
        suggestion: `总结 ${biggestGain.subject} 这段时间做对的关键动作（如专题突破、错题重做频率或答题顺序调整），尝试迁移到其他科目。`,
        subject: biggestGain.subject,
        action: { type: "view-subjects", label: "查看单科画像" },
        secondaryAction: null,
      });
    }
  }

  // ── 3. Structure: six-subject balance & gain from lifting weakest link ─────
  if (strongestEntry && weakestEntry && strongestEntry[0] !== weakestEntry[0]) {
    const spread = round1(strongestEntry[1].rate - weakestEntry[1].rate);
    if (spread >= 15) {
      const meanRate = averageRateLast3 ?? weakestEntry[1].rate;
      const gainPoints = round1(Math.max(0, ((meanRate - weakestEntry[1].rate) / 100) * weakestEntry[1].maxScore));
      items.push({
        id: "structure-imbalance",
        category: "structure",
        tone: spread >= 24 ? "warning" : "info",
        priority: 80,
        title: `六科结构差异明显：${weakestEntry[0]}得分率低于最强科目 ${spread} 个百分点`,
        evidence: [
          `近期得分率最高：${strongestEntry[0]} ${strongestEntry[1].rate}%；最低：${weakestEntry[0]} ${weakestEntry[1].rate}%`,
          averageRateLast3 !== null ? `六科平均得分率约 ${averageRateLast3}%` : "按近期平均分计算",
          gainPoints > 0 ? `若 ${weakestEntry[0]} 提升至六科平均得分率（${meanRate}%），折算总分约可增加 ${gainPoints} 分` : "补齐短板对总分提升最直接",
        ],
        suggestion: `从单位时间收益看，提升 ${weakestEntry[0]} 的中低档题得分率比继续拔高 ${strongestEntry[0]} 更容易带来总分增量。建议每周优先为 ${weakestEntry[0]} 安排 3–4 个基础与中档专题番茄。`,
        subject: weakestEntry[0],
        action: taskAction(`生成${weakestEntry[0]}补强任务`, `${weakestEntry[0]}中低档题得分率提升训练`, weakestEntry[0], 4, "homework"),
        secondaryAction: { type: "decompose", label: "拆解为执行步骤", title: `${weakestEntry[0]}中低档题专题突破`, subject: weakestEntry[0] },
      });
    }
  }

  // ── 4. Ranking: external percentile vs raw score illusion + divergence ─────
  if (last) {
    const ranked = last.subjects.filter((item) => item.rankTopPercent !== null);
    if (ranked.length >= 3) {
      const byRankAsc = [...ranked].sort((a, b) => (a.rankTopPercent ?? 100) - (b.rankTopPercent ?? 100));
      const rankBest = byRankAsc[0]!;
      const rankWorst = byRankAsc[byRankAsc.length - 1]!;
      const spread = round1((rankWorst.rankTopPercent ?? 0) - (rankBest.rankTopPercent ?? 0));

      if (rankWorst.subject !== rankBest.subject && spread >= 22) {
        items.push({
          id: "rank-spread",
          category: "ranking",
          tone: "info",
          priority: 74,
          title: `按年级排名看，${rankWorst.subject}的相对位置最靠后（前 ${rankWorst.rankTopPercent}%）`,
          evidence: [
            ...byRankAsc.slice(0, 3).map((item) => `${item.subject}：年级前 ${item.rankTopPercent}%（得分率 ${item.rate}%）`),
            `${rankWorst.subject}：年级前 ${rankWorst.rankTopPercent}%（得分率 ${rankWorst.rate}%）`,
          ],
          suggestion: "不同科目试卷难度不同，绝对分数高低不等于竞争力强弱。排复习优先级时，优先处理年级百分位最靠后的科目，投入产出更可控。",
          subject: rankWorst.subject,
          action: taskAction(`补强${rankWorst.subject}`, `${rankWorst.subject}相对排名提升专题训练`, rankWorst.subject, 4, "review"),
          secondaryAction: { type: "view-subjects", label: "查看六科排名表" },
        });
      }

      // Find score-rate leader vs percentile leader mismatch (hard paper advantage).
      const byRateDesc = [...ranked].sort((a, b) => b.rate - a.rate);
      const rateLeader = byRateDesc[0]!;
      if (
        rankBest.subject !== rateLeader.subject &&
        rateLeader.rankTopPercent !== null &&
        (rateLeader.rankTopPercent - (rankBest.rankTopPercent ?? 0)) >= 12
      ) {
        items.push({
          id: "rank-vs-score-illusion",
          category: "ranking",
          tone: "info",
          priority: 66,
          title: `分数印象与真实排名存在偏差：${rankBest.subject}虽非最高分，但年级位置更靠前`,
          evidence: [
            `${rateLeader.subject}得分率最高（${rateLeader.rate}%），但年级前 ${rateLeader.rankTopPercent}%`,
            `${rankBest.subject}得分率 ${rankBest.rate}%，年级排名前 ${rankBest.rankTopPercent}%`,
            "原因通常是各科试卷难度或考生群体分布不同",
          ],
          suggestion: `不要被 ${rateLeader.subject} 的绝对分数迷惑——它在本次选考/同卷群体中相对竞争力其实弱于 ${rankBest.subject}。建议按年级百分位而非裸分判断短板。`,
          subject: rateLeader.subject,
          action: { type: "view-subjects", label: "查看排名百分位对比" },
          secondaryAction: null,
        });
      }
    }

    // Overall score vs grade-rank divergence.
    if (
      last.deltaTotal !== null &&
      last.deltaGradeRank !== null &&
      Math.abs(last.deltaTotal) >= 6 &&
      Math.abs(last.deltaGradeRank) >= 10
    ) {
      const scoreUp = last.deltaTotal > 0;
      const rankUp = last.deltaGradeRank > 0;
      if (scoreUp !== rankUp) {
        items.push({
          id: "score-rank-divergence",
          category: "ranking",
          tone: "info",
          priority: 78,
          title: `分数与排名走势相反：总分${scoreUp ? "上升" : "下降"} ${absNum(last.deltaTotal)} 分，年级排名却${rankUp ? "前进" : "后退"} ${absNum(last.deltaGradeRank)} 名`,
          evidence: [
            `较基准考试「${last.baseline?.name ?? "上次"}」变化 ${signed(last.deltaTotal, " 分")}`,
            `年级排名变化：${rankUp ? "前进" : "后退"} ${absNum(last.deltaGradeRank)} 名${last.gradeParticipants ? `（参考人数 ${last.gradeParticipants} 人）` : ""}`,
            last.gradeTopPercent !== null ? `当前年级百分位：前 ${last.gradeTopPercent}%` : "未填写年级参考人数",
          ],
          suggestion: scoreUp
            ? "总分上涨但排名后退，通常说明本次试卷整体偏易、群体分数普涨。以排名和百分位判断自身相对位置更可靠，不必因裸分上涨而放松。"
            : "总分下降但排名反而前进，说明本次试题整体偏难（如联考压轴题难度加大）。这种“裸分下降但竞争力上升”是积极信号，重点复盘具体失分题型即可。",
          subject: null,
          action: { type: "view-trend", label: "切换查看排名走势" },
          secondaryAction: null,
        });
      }
    } else if (last.gradeRank !== null && last.gradeParticipants !== null) {
      items.push({
        id: "rank-position-summary",
        category: "ranking",
        tone: "info",
        priority: 45,
        title: `当前年级位置：第 ${last.gradeRank} 名（前 ${last.gradeTopPercent ?? "—"}%）`,
        evidence: [
          `年级参考人数 ${last.gradeParticipants} 人${last.classRank !== null ? `；班级排名第 ${last.classRank} 名` : ""}`,
          last.deltaGradeRank !== null ? `较基准名次${last.deltaGradeRank >= 0 ? "前进" : "后退"} ${absNum(last.deltaGradeRank)} 名` : "录入下一场排名后可对比进退",
          last.gradeTopPercentChange !== null ? `百分位较基准${last.gradeTopPercentChange >= 0 ? "前移" : "后移"} ${absNum(last.gradeTopPercentChange)} 个百分点` : "参考人数变化时优先看百分位",
        ],
        suggestion: "联考与校级月考的参考群体不同，跨范围比较时建议以“前 X%”百分位和“同范围考试”筛选为准。",
        subject: null,
        action: { type: "view-trend", label: "查看排名曲线" },
        secondaryAction: null,
      });
    }
  }

  // ── 5. Assignment: grade-assigned score delta analysis ─────────────────────
  if (profile) {
    const assignedSubjects =
      profile.mode === "3+1+2"
        ? profile.subjects.filter(
            (subject) =>
              !( ["语文", "数学", "英语"] as Subject[] ).includes(subject) && subject !== profile.primaryElective,
          )
        : profile.electiveSubjects;
    const stats = assignedSubjects
      .map((subject) => summarizeSubjectStats(series, subject))
      .filter((item) => item.assignedSampleCount >= 2 && item.averageAssignedDelta !== null);

    const negative = [...stats].filter((item) => (item.averageAssignedDelta ?? 0) <= -2.5).sort((a, b) => (a.averageAssignedDelta ?? 0) - (b.averageAssignedDelta ?? 0))[0];
    const positive = [...stats].filter((item) => (item.averageAssignedDelta ?? 0) >= 3).sort((a, b) => (b.averageAssignedDelta ?? 0) - (a.averageAssignedDelta ?? 0))[0];

    if (negative) {
      const recentSamples = series
        .map((point) => point.bySubject[negative.subject])
        .filter((s): s is NonNullable<typeof s> => Boolean(s && s.rawScore !== null))
        .slice(-3)
        .map((s) => `原始 ${s.rawScore} → 赋分 ${s.score}（${signed(s.assignedDelta ?? 0)}）`);
      items.push({
        id: `assignment-negative-${negative.subject}`,
        category: "assignment",
        tone: "warning",
        priority: 64,
        title: `${negative.subject}赋分平均比原始分低 ${absNum(negative.averageAssignedDelta ?? 0)} 分`,
        evidence: [
          `基于 ${negative.assignedSampleCount} 场填写了原始分的记录`,
          ...recentSamples,
          `当前使用赋分规则：${getAssignmentRule(profile.assignmentRuleId).shortName}`,
        ],
        suggestion: "负增益通常说明卷面原始分落在同科考生密集的中段区间，同分人数多、排位靠后。减少选择题与基础填空的小失误，比攻克压轴题更能推动排名越过密集区。",
        subject: negative.subject,
        action: { type: "view-subjects", label: "查看原始分与赋分对比" },
        secondaryAction: taskAction("生成减少失误训练", `${negative.subject}基础题限时零失误训练`, negative.subject, 3, "paper"),
      });
    } else if (positive) {
      items.push({
        id: `assignment-positive-${positive.subject}`,
        category: "assignment",
        tone: "success",
        priority: 42,
        title: `${positive.subject}赋分表现占优，平均增益 +${absNum(positive.averageAssignedDelta ?? 0)} 分`,
        evidence: [
          `基于 ${positive.assignedSampleCount} 场填写了原始分的记录，赋分后平均提升 ${absNum(positive.averageAssignedDelta ?? 0)} 分`,
          "说明你的卷面分在同科选考群体中处于相对靠前的比例区间",
        ],
        suggestion: "该科的选考竞争力较好，后续保持稳定的复习节奏即可，不必因卷面原始分看似不高而焦虑。",
        subject: positive.subject,
        action: { type: "view-subjects", label: "查看单科趋势" },
        secondaryAction: null,
      });
    }
  }

  // ── 6. Stability: volatility vs anchor subjects ────────────────────────────
  {
    const stats = candidateSubjects
      .map((subject) => summarizeSubjectStats(series, subject))
      .filter((item) => item.count >= 3);
    const volatile = [...stats].sort((a, b) => b.rateStdDev - a.rateStdDev)[0];
    const stable = [...stats].sort((a, b) => a.rateStdDev - b.rateStdDev)[0];
    if (volatile && volatile.rateStdDev > 7.5) {
      items.push({
        id: `stability-${volatile.subject}`,
        category: "stability",
        tone: "warning",
        priority: 70,
        title: `${volatile.subject}成绩波动较大，得分率标准差达 ${volatile.rateStdDev} 个百分点`,
        evidence: [
          `近 ${volatile.count} 场最高分 ${volatile.bestScore}、最低分 ${volatile.lowestScore}（得分率极差约 ${round1(((volatile.bestScore ?? 0) - (volatile.lowestScore ?? 0)) / ((series.find((p) => p.bySubject[volatile.subject])?.bySubject[volatile.subject]?.maxScore) ?? 100) * 100)} 个百分点）`,
          `折算分数振幅约 ${absNum(((volatile.bestScore ?? 0) - (volatile.lowestScore ?? 0)))} 分`,
          stable && stable.subject !== volatile.subject ? `同期最稳定科目为 ${stable.subject}（得分率标准差 ${stable.rateStdDev}%）` : "建议以近 3 次最低分为底线制定保底策略",
        ],
        suggestion: `波动大往往与基础题型熟练度或考试节奏有关。建议对 ${volatile.subject} 进行限时整卷/板块演练，固定各题型用时上限，优先保证会做的题全部拿分。`,
        subject: volatile.subject,
        action: { type: "pace", label: `进行${volatile.subject}配时训练`, subject: volatile.subject },
        secondaryAction: taskAction("生成限时稳定性任务", `${volatile.subject}限时整卷与基础题稳定性训练`, volatile.subject, 2, "paper"),
      });
    }
  }

  // ── 7. Effort × outcome cross-analysis (uses focus sessions) ───────────────
  const minutes14BySubject = sumFocusMinutesLastDays(sessions, todayKey, 14);
  const totalMinutes14 = Object.values(minutes14BySubject).reduce((sum, v) => sum + v, 0);
  if (totalMinutes14 > 0 && last?.baseline) {
    const effortCandidates = last.subjects
      .filter((item) => item.deltaScore !== null)
      .map((item) => ({
        subject: item.subject,
        deltaScore: item.deltaScore ?? 0,
        deltaRate: item.deltaRate ?? 0,
        minutes: minutes14BySubject[item.subject] ?? 0,
        share: ((minutes14BySubject[item.subject] ?? 0) / totalMinutes14) * 100,
      }));

    const highEffortLowGain = effortCandidates
      .filter((item) => item.share >= 20 && item.deltaScore <= -3)
      .sort((a, b) => b.share - a.share)[0];
    const lowEffortDrop = effortCandidates
      .filter((item) => item.share < 9 && item.deltaScore <= -4)
      .sort((a, b) => a.share - b.share)[0];

    if (highEffortLowGain) {
      items.push({
        id: `effort-low-return-${highEffortLowGain.subject}`,
        category: "effort",
        tone: "warning",
        priority: 84,
        title: `${highEffortLowGain.subject}投入不少但产出未兑现：近 14 天投入占比 ${round1(highEffortLowGain.share)}%，成绩反降 ${absNum(highEffortLowGain.deltaScore)} 分`,
        evidence: [
          `近 14 天 ${highEffortLowGain.subject}专注 ${highEffortLowGain.minutes} 分钟，占全科总专注（${totalMinutes14} 分钟）的 ${round1(highEffortLowGain.share)}%`,
          `该科较基准考试得分变化 ${signed(highEffortLowGain.deltaScore, " 分")}（得分率 ${signed(highEffortLowGain.deltaRate, " 个百分点")}）`,
          "高投入未转化为分数时，常见原因是重复刷已会题、错题未重做或只看解析不动笔",
        ],
        suggestion: `建议本周把 ${highEffortLowGain.subject} 的时间从“按量刷题”切换为“错因归类 + 主动回忆重做”：每次限时 25 分钟重做错题，合上答案复述解题入口。`,
        subject: highEffortLowGain.subject,
        action: { type: "mistakes", label: "去错题本复盘", subject: highEffortLowGain.subject, examName: null },
        secondaryAction: taskAction("生成错题重做任务", `${highEffortLowGain.subject}错题限时重做与主动复述`, highEffortLowGain.subject, 3, "mistake"),
      });
    } else if (lowEffortDrop) {
      items.push({
        id: `effort-low-input-${lowEffortDrop.subject}`,
        category: "effort",
        tone: "warning",
        priority: 76,
        title: `${lowEffortDrop.subject}近两周投入偏低（占 ${round1(lowEffortDrop.share)}%），成绩随之下滑`,
        evidence: [
          `近 14 天 ${lowEffortDrop.subject}专注仅 ${lowEffortDrop.minutes} 分钟（六科平均约 ${Math.round(totalMinutes14 / 6)} 分钟）`,
          `本场该科较基准变化 ${signed(lowEffortDrop.deltaScore, " 分")}`,
        ],
        suggestion: `下周给 ${lowEffortDrop.subject} 固定 4 个番茄时段（约 100 分钟）用于基础专题与错题回炉，并在周计划中检查时间配比是否足够。`,
        subject: lowEffortDrop.subject,
        action: taskAction(`补足${lowEffortDrop.subject}投入`, `${lowEffortDrop.subject}基础专题回炉（4 个番茄）`, lowEffortDrop.subject, 4, "review"),
        secondaryAction: { type: "planner", label: "调整周计划配比" },
      });
    } else {
      const matched = effortCandidates
        .filter((item) => item.share >= 18 && item.deltaScore >= 6)
        .sort((a, b) => b.deltaScore - a.deltaScore)[0];
      if (matched) {
        items.push({
          id: `effort-matched-${matched.subject}`,
          category: "effort",
          tone: "success",
          priority: 40,
          title: `${matched.subject}投入与产出正向匹配：近 14 天投入占比 ${round1(matched.share)}%，成绩提升 ${absNum(matched.deltaScore)} 分`,
          evidence: [
            `近 14 天专注 ${matched.minutes} 分钟，占全科投入 ${round1(matched.share)}%`,
            `得分较基准提高 ${absNum(matched.deltaScore)} 分`,
          ],
          suggestion: "说明当前的复习内容与方法对该科有效，保持现有节奏并定期回顾错题即可。",
          subject: matched.subject,
          action: { type: "view-subjects", label: "查看单科详情" },
          secondaryAction: null,
        });
      }
    }
  }

  // ── 8. Goal gap & allocation ───────────────────────────────────────────────
  const allocation = computeGoalAllocation(profile, series);
  if (allocation) {
    if (allocation.surplus) {
      items.push({
        id: "goal-surplus",
        category: "goal",
        tone: "success",
        priority: 62,
        title: `${allocation.baselineLabel}（${allocation.baselineTotal} 分）已超过设定目标总分 ${allocation.targetTotalScore} 分`,
        evidence: [
          `超出目标 ${round1(allocation.baselineTotal - allocation.targetTotalScore)} 分`,
          last?.gradeTopPercent !== null && last?.gradeTopPercent !== undefined ? `最近年级百分位：前 ${last.gradeTopPercent}%` : "可补充年级排名以对标录取位次",
        ],
        suggestion: "总分已过目标线后，重点从“追求更高分”转向“防失手”：收敛薄弱场次的下限，确保正式考试稳定发挥。",
        subject: null,
        action: { type: "view-trend", label: "查看目标线趋势" },
        secondaryAction: null,
      });
    } else {
      const topAllocations = [...allocation.allocations].sort((a, b) => b.suggestedDelta - a.suggestedDelta).slice(0, 3);
      const first = topAllocations[0];
      items.push({
        id: "goal-gap",
        category: "goal",
        tone: "info",
        priority: allocation.gap >= 60 ? 72 : 56,
        title: `距目标总分 ${allocation.targetTotalScore} 分还差约 ${allocation.gap} 分（按${allocation.baselineLabel} ${allocation.baselineTotal} 分测算）`,
        evidence: [
          ...topAllocations.map((item) => `${item.subject}：当前均分 ${item.currentAverage}，建议阶段增量 +${item.suggestedDelta}（折算目标约 ${item.suggestedTarget} / ${item.maxScore}）`),
          "增量按各科距满分空间分配，单科目标已自动封顶不超过满分",
        ],
        suggestion: first
          ? `把 ${allocation.gap} 分的总目标拆小：未来 2–3 周先聚焦 ${topAllocations.slice(0, 2).map((i) => i.subject).join("、")} 的可拿分题型，不必六科同时平均用力。`
          : "结合周计划逐步推进。",
        subject: first?.subject ?? null,
        action: first ? taskAction("生成首科提分任务", `${first.subject}阶段提分专题训练（目标 +${first.suggestedDelta} 分）`, first.subject, 4, "homework") : null,
        secondaryAction: { type: "planner", label: "去周计划分配时间" },
      });
    }
  }

  // ── 9. Reason aggregation from recent exams ────────────────────────────────
  if (series.length > 0) {
    const recentForReasons = series.slice(-3);
    const counts = new Map<ErrorReason, number>();
    let totalTags = 0;
    for (const point of recentForReasons) {
      for (const entry of point.subjects) {
        for (const reason of entry.reasons) {
          counts.set(reason, (counts.get(reason) ?? 0) + 1);
          totalTags += 1;
        }
      }
    }
    const sortedReasons = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const top = sortedReasons[0];
    if (top && totalTags >= 3 && top[1] >= 2) {
      const [reason, count] = top;
      const label = REASON_META[reason];
      const share = Math.round((count / totalTags) * 100);
      const isTime = reason === "time";
      const isCareless = reason === "calculation" || reason === "reading";
      items.push({
        id: `reason-${reason}`,
        category: "reason",
        tone: isCareless || isTime ? "warning" : "info",
        priority: isTime || isCareless ? 69 : 58,
        title: `近 3 场考试标记最多的失分原因是「${label}」（占 ${share}%）`,
        evidence: [
          `近 ${recentForReasons.length} 场共标记 ${totalTags} 个科目错因，其中「${label}」出现 ${count} 次`,
          sortedReasons.slice(0, 3).map(([r, c]) => `${REASON_META[r]} ${c} 次`).join("，"),
          isCareless || isTime ? "这类失分不完全依赖新知识学习，通过限时规范训练可在短期内回收分数" : "知识性失分需要通过概念梳理与错题变式重做解决",
        ],
        suggestion: isTime
          ? "时间不足导致丢分，说明做题顺序或单题止损点需要调整。建议用配时训练设定各板块提醒线，到线未完成先跳过，优先拿下全卷会做题。"
          : isCareless
            ? "审题与计算失误占比高时，继续刷难题收益很低。建议训练时强制圈画题干限制条件、规范草稿分区，并预留 5–8 分钟只检查填涂与计算符号。"
            : `「${label}」需要通过错题重做与同类变式检验来消除。先确保错题本中相关错题复习清零，再补充新题。`,
        subject: null,
        action: isTime
          ? { type: "pace", label: "进入配时训练", subject: last?.subjects[0]?.subject ?? "数学" }
          : isCareless
            ? taskAction("生成限时规范训练", `审题圈画与计算规范限时训练（针对${label}）`, last?.subjects[0]?.subject ?? "数学", 2, "paper")
            : { type: "mistakes", label: "去错题本复习", subject: null, examName: null },
        secondaryAction: isTime || isCareless ? { type: "mistakes", label: "查看错题本", subject: null, examName: null } : null,
      });
    }
  }

  // ── 10. Gentle follow-up: latest exam missing reflection ───────────────────
  if (last && last.exam.reflection.trim().length < 10) {
    items.push({
      id: "reflection-missing",
      category: "trend",
      tone: "info",
      priority: 24,
      title: `「${last.exam.name}」尚未写下复盘反思`,
      evidence: ["成绩与排名已经录入，但反思与改进行动为空", "写清 1 个主要失分原因和 2 条具体行动，比单纯记录分数更能指导下一场"],
      suggestion: "点击「去写复盘」可使用自动生成的数据摘要与复盘三问模板，1 分钟即可完成复盘。",
      subject: null,
      action: { type: "view-exam", label: "去写复盘与行动", examId: last.exam.id },
      secondaryAction: null,
    });
  }

  // Deduplicate by id and sort by priority descending.
  const deduped = new Map<string, ExamInsightItem>();
  for (const item of items) {
    if (!deduped.has(item.id)) deduped.set(item.id, item);
  }
  const sortedItems = [...deduped.values()].sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));

  const canCompare = series.some((point) => point.baseline !== null);
  const fullSelectionExams = series.filter((point) => point.isFullSelection).length;
  const readinessMessage =
    series.length === 0
      ? "录入第 1 场考试成绩后，笃学将立即生成本场六科结构与目标差距分析。"
      : !canCompare
        ? `已录入 ${series.length} 场考试。再记录 1 场后，自动开启涨跌归因、六科贡献拆解、排名进退与投入产出诊断。`
        : `已基于 ${series.length} 场考试（其中 ${fullSelectionExams} 场六科完整）自动生成 ${sortedItems.length} 条诊断结论，数据变化时实时更新。`;

  const averageRateLast3Val =
    comparableSeries.length > 0
      ? round1(
          comparableSeries
            .slice(-3)
            .reduce((sum, point) => sum + point.totalRate, 0) / Math.min(3, comparableSeries.length),
        )
      : null;

  return {
    items: sortedItems,
    readiness: {
      totalExams: series.length,
      fullSelectionExams,
      canCompare,
      message: readinessMessage,
    },
    summary: {
      latestTotal: last?.totalScore ?? null,
      latestTotalMax: last?.totalMaxScore ?? null,
      latestRate: last?.totalRate ?? null,
      latestDeltaTotal: lastComparable?.deltaTotal ?? null,
      latestGradeRank: last?.gradeRank ?? null,
      latestDeltaGradeRank: lastComparable?.deltaGradeRank ?? null,
      averageRateLast3: averageRateLast3Val,
      strongestSubject: strongestEntry && sortedByRate.length > 1 ? strongestEntry[0] : null,
      weakestSubject: weakestEntry && sortedByRate.length > 1 ? weakestEntry[0] : null,
    },
  };
}

/** Generate a self-contained Markdown report for teachers, parents or archiving. */
export function buildExamReportMarkdown(
  input: GenerateExamInsightsInput & { studentName?: string },
): string {
  const report = generateExamInsights(input);
  const series = buildExamSeries(input.records, input.profile, {
    baselineMode: input.baselineMode ?? "previous",
    explicitBaselineId: input.explicitBaselineId ?? null,
  });
  const profile = input.profile;
  const lines: string[] = [];
  lines.push("# 笃学 · 成绩跟踪与自动诊断报告");
  lines.push("");
  lines.push(`- 生成日期：${input.todayKey}`);
  if (input.studentName && input.studentName !== "未设置") lines.push(`- 学生称呼：${input.studentName}`);
  if (profile) {
    lines.push(`- 省份与模式：${profile.province} · 新高考 ${profile.mode}`);
    lines.push(`- 选考科目：${profile.electiveSubjects.join("、")}`);
    lines.push(`- 赋分规则参考：${getAssignmentRule(profile.assignmentRuleId).name}`);
    lines.push(`- 目标总分：${profile.targetTotalScore} 分`);
  }
  lines.push(`- 数据口径：成绩以录入的“计入成绩”为准，得分率 = 计入成绩 ÷ 单科满分；百分位 = 排名 ÷ 参考人数。`);
  lines.push("");
  lines.push("## 一、自动诊断摘要");
  lines.push("");
  lines.push(`> ${report.readiness.message}`);
  lines.push("");
  if (report.items.length === 0) {
    lines.push("暂无可生成的诊断结论，请先录入考试成绩。");
  } else {
    for (const item of report.items) {
      lines.push(`### ${item.title}`);
      lines.push("");
      lines.push(`- 分类：${INSIGHT_CATEGORY_META[item.category]}`);
      for (const evidence of item.evidence) lines.push(`- 依据：${evidence}`);
      lines.push(`- 建议：${item.suggestion}`);
      if (item.action) lines.push(`- 建议动作：${item.action.label}`);
      lines.push("");
    }
  }

  lines.push("## 二、历次考试成绩一览");
  lines.push("");
  const subjects = profile?.subjects ?? (series[series.length - 1]?.expectedSubjects ?? []);
  lines.push(`| 日期 | 考试名称 | 总分 | 得分率 | 年级排名 | 班级排名 | ${subjects.join(" | ")} |`);
  lines.push(`| --- | --- | --- | --- | --- | --- | ${subjects.map(() => "---").join(" | ")} |`);
  for (const point of [...series].reverse()) {
    const subjectCells = subjects.map((subject) => {
      const entry = point.bySubject[subject];
      return entry ? `${entry.score}` : "—";
    });
    lines.push(
      `| ${point.exam.date} | ${point.exam.name.replace(/\|/g, "/")} | ${point.totalScore}/${point.totalMaxScore} | ${point.totalRate}% | ${point.gradeRank ?? "—"} | ${point.classRank ?? "—"} | ${subjectCells.join(" | ")} |`,
    );
  }
  lines.push("");

  lines.push("## 三、考后复盘与行动记录");
  lines.push("");
  const withNotes = series.filter((point) => point.exam.reflection.trim() || point.exam.nextActions.length > 0);
  if (withNotes.length === 0) {
    lines.push("暂未填写复盘反思或改进行动。");
  }
  for (const point of withNotes.reverse()) {
    lines.push(`### ${point.exam.date} · ${point.exam.name}`);
    lines.push("");
    lines.push(`考试类型：${EXAM_TYPE_META[point.exam.type]} · 范围：${EXAM_SCOPE_META[point.exam.scope]}`);
    lines.push("");
    if (point.exam.reflection.trim()) {
      for (const paragraph of point.exam.reflection.trim().split("\n")) {
        if (paragraph.trim()) lines.push(`> ${paragraph.trim()}`);
      }
      lines.push("");
    }
    if (point.exam.nextActions.length > 0) {
      lines.push(`改进行动（已完成 ${point.actionDoneCount}/${point.actionTotalCount}）：`);
      for (const action of point.exam.nextActions) {
        lines.push(`- [${action.done ? "x" : " "}] ${action.subject ? `【${action.subject}】` : ""}${action.text}`);
      }
      lines.push("");
    }
  }

  lines.push("---");
  lines.push(`由笃学学习工作台在本机根据录入数据自动生成 · 报告日期：${formatShortDate(input.todayKey)}`);
  return lines.join("\n");
}
