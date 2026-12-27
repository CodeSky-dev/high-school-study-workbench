import { daysBetween, getStreakDays, toDateKey, type AppState } from "@study/core";

export type MilestoneIcon =
  | "bookmark"
  | "timer"
  | "target"
  | "review"
  | "calendar"
  | "tasks"
  | "layers"
  | "blossom";

export interface MilestoneDefinition {
  id: string;
  title: string;
  description: string;
  clue?: string;
  icon: MilestoneIcon;
  secret?: boolean;
}

export interface MilestoneStatus extends MilestoneDefinition {
  earned: boolean;
  progressLabel: string;
  progressPercent: number;
}

export const MILESTONE_DEFINITIONS: MilestoneDefinition[] = [
  { id: "first-task", title: "第一项任务", description: "创建第一项学习任务，把计划落到纸面", icon: "bookmark" },
  { id: "first-focus", title: "第一段专注", description: "完成第一段至少 1 分钟的专注计时", icon: "timer" },
  { id: "goal-reached", title: "目标达成", description: "单日专注时长达到设定的每日目标", icon: "target" },
  { id: "first-review", title: "第一次复习", description: "完成一次错题自评并更新复习日期", icon: "review" },
  { id: "week-streak", title: "连续七天", description: "连续 7 个自然日都有专注记录", icon: "calendar" },
  { id: "ten-tasks", title: "十项完成", description: "累计完成 10 项学习任务", icon: "tasks" },
  { id: "fifty-sessions", title: "五十段专注", description: "累计记录 50 段专注计时", icon: "layers" },
  { id: "first-exam", title: "首次记录", description: "记录第 1 场真实考试成绩，开始长期跟踪", icon: "bookmark" },
  { id: "exam-reflection", title: "考后复盘", description: "为一场真实考试写下反思并列出改进行动", icon: "review" },
  { id: "five-exams", title: "五次跟踪", description: "累计记录 5 场真实考试成绩，形成个人趋势", icon: "target" },
  {
    id: "secret-bookmark",
    title: "梅花书签",
    description: "一枚藏在品牌书签里的特别印记",
    clue: "线索：在短时间内多点几次左上角的笃学书签",
    icon: "blossom",
    secret: true,
  },
];

export const MILESTONES_STORAGE_KEY = "daxue.desk.milestones.v1";

function longestStreakDays(sessions: AppState["sessions"]): number {
  const dates = Array.from(new Set(sessions.filter((s) => s.minutes > 0).map((s) => s.date))).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const date of dates) {
    if (prev && daysBetween(prev, date) === 1) run += 1;
    else run = 1;
    best = Math.max(best, run);
    prev = date;
  }
  return best;
}

function bestDayMinutes(state: AppState): number {
  const byDate = new Map<string, number>();
  for (const session of state.sessions) {
    byDate.set(session.date, (byDate.get(session.date) ?? 0) + session.minutes);
  }
  let best = 0;
  for (const minutes of byDate.values()) best = Math.max(best, minutes);
  return best;
}

/** Evaluate milestones from real study data, keeping previously unlocked stamps unlocked. */
export function evaluateMilestones(
  state: AppState,
  previouslyUnlocked: Iterable<string> = [],
  today: Date = new Date(),
): MilestoneStatus[] {
  const unlocked = new Set(previouslyUnlocked);
  const todayKey = toDateKey(today);
  const completedTasks = state.tasks.filter((task) => task.completed).length;
  const reviewCount = state.mistakes.reduce((sum, item) => sum + item.reviewCount, 0);
  const streak = Math.max(getStreakDays(state.sessions, todayKey), longestStreakDays(state.sessions));
  const bestMinutes = bestDayMinutes(state);
  const realExams = (state.examRecords ?? []).filter((exam) => !exam.isDemo);
  const reflectedExams = realExams.filter(
    (exam) => exam.reflection.trim().length > 0 && exam.nextActions.length > 0,
  ).length;

  const stats: Record<string, { met: boolean; label: string; percent: number }> = {
    "first-task": { met: state.tasks.length > 0, label: state.tasks.length > 0 ? "已达成" : "0 / 1", percent: state.tasks.length > 0 ? 100 : 0 },
    "first-focus": { met: state.sessions.length > 0, label: state.sessions.length > 0 ? "已达成" : "0 / 1", percent: state.sessions.length > 0 ? 100 : 0 },
    "goal-reached": {
      met: bestMinutes >= state.profile.dailyFocusGoalMinutes,
      label: `最高单日 ${bestMinutes} / ${state.profile.dailyFocusGoalMinutes} 分钟`,
      percent: Math.min(100, Math.round((bestMinutes / state.profile.dailyFocusGoalMinutes) * 100)),
    },
    "first-review": { met: reviewCount > 0, label: reviewCount > 0 ? `已复习 ${reviewCount} 次` : "0 / 1", percent: reviewCount > 0 ? 100 : 0 },
    "week-streak": { met: streak >= 7, label: `最长连续 ${Math.min(7, streak)} / 7 天`, percent: Math.min(100, Math.round((streak / 7) * 100)) },
    "ten-tasks": { met: completedTasks >= 10, label: `${Math.min(10, completedTasks)} / 10 项`, percent: Math.min(100, completedTasks * 10) },
    "fifty-sessions": { met: state.sessions.length >= 50, label: `${Math.min(50, state.sessions.length)} / 50 段`, percent: Math.min(100, Math.round((state.sessions.length / 50) * 100)) },
    "first-exam": { met: realExams.length >= 1, label: realExams.length >= 1 ? "已达成" : "0 / 1", percent: realExams.length >= 1 ? 100 : 0 },
    "exam-reflection": { met: reflectedExams >= 1, label: reflectedExams >= 1 ? "已达成" : "0 / 1", percent: reflectedExams >= 1 ? 100 : 0 },
    "five-exams": { met: realExams.length >= 5, label: `${Math.min(5, realExams.length)} / 5 场`, percent: Math.min(100, Math.round((realExams.length / 5) * 100)) },
    "secret-bookmark": { met: unlocked.has("secret-bookmark"), label: unlocked.has("secret-bookmark") ? "已发现" : "待发现", percent: unlocked.has("secret-bookmark") ? 100 : 0 },
  };

  return MILESTONE_DEFINITIONS.map((def) => {
    const stat = stats[def.id]!;
    const earned = unlocked.has(def.id) || stat.met;
    return {
      ...def,
      earned,
      progressLabel: earned && def.id !== "secret-bookmark" ? "已达成" : stat.label,
      progressPercent: earned ? 100 : stat.percent,
    };
  });
}

export interface StoredMilestones {
  unlockedIds: string[];
  secretBookmark: boolean;
}

export function readStoredMilestones(): StoredMilestones {
  if (typeof window === "undefined") return { unlockedIds: [], secretBookmark: false };
  try {
    const raw = window.localStorage.getItem(MILESTONES_STORAGE_KEY);
    if (!raw) return { unlockedIds: [], secretBookmark: false };
    const parsed = JSON.parse(raw) as Partial<StoredMilestones>;
    const ids = Array.isArray(parsed.unlockedIds)
      ? parsed.unlockedIds.filter((id): id is string => typeof id === "string")
      : [];
    return {
      unlockedIds: ids,
      secretBookmark: Boolean(parsed.secretBookmark) || ids.includes("secret-bookmark"),
    };
  } catch {
    return { unlockedIds: [], secretBookmark: false };
  }
}

export function writeStoredMilestones(value: StoredMilestones): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MILESTONES_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Ignore private mode or quota errors; milestones still work in memory.
  }
}
