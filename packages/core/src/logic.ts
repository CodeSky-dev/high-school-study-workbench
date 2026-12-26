import { addDaysKey, daysBetween, parseDateKey, toDateKey, WEEKDAY_SHORT } from "./date";
import type {
  AppState,
  ErrorReason,
  Mistake,
  ReviewRating,
  Subject,
  Task,
} from "./schemas";

export const SUBJECT_META: Record<Subject, { color: string; soft: string; label: string }> = {
  语文: { color: "#a64953", soft: "#f7e8ea", label: "语文" },
  数学: { color: "#3d6896", soft: "#e9eff5", label: "数学" },
  英语: { color: "#2f7a6a", soft: "#e5f1ee", label: "英语" },
  物理: { color: "#6a5a94", soft: "#edeaf5", label: "物理" },
  化学: { color: "#a87a3d", soft: "#f6eee0", label: "化学" },
  生物: { color: "#5e9f7e", soft: "#e8f1ec", label: "生物" },
  政治: { color: "#a85a7a", soft: "#f7e9ef", label: "政治" },
  历史: { color: "#8a6a4e", soft: "#f3ece5", label: "历史" },
  地理: { color: "#6b7a45", soft: "#eef0e4", label: "地理" },
};

export const REASON_ORDER: ErrorReason[] = ["concept", "reading", "calculation", "memory", "time", "method"];

export function computeNextReview(
  mistake: Pick<Mistake, "mastery" | "reviewCount">,
  rating: ReviewRating,
  fromDate: Date = new Date(),
) {
  const baseKey = toDateKey(fromDate);
  let days = 1;
  let mastery = mistake.mastery;

  switch (rating) {
    case "again":
      days = 1;
      mastery = 0;
      break;
    case "hard":
      days = 2;
      mastery = Math.min(mastery, 1);
      break;
    case "good":
      days = mistake.mastery >= 2 ? 4 : mistake.mastery === 1 ? 3 : 2;
      mastery = Math.min(3, mistake.mastery + 1);
      break;
    case "easy":
      days = mistake.mastery >= 1 ? 7 : 5;
      mastery = Math.min(3, mistake.mastery + 1);
      break;
  }

  return {
    mastery,
    nextReviewDate: addDaysKey(baseKey, days),
    reviewCount: mistake.reviewCount + 1,
    days,
  };
}

export function sortTasks(tasks: Task[], _todayKey: string): Task[] {
  const priorityRank = { high: 0, medium: 1, low: 2 } as const;
  return [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    const pDiff = priorityRank[a.priority] - priorityRank[b.priority];
    if (pDiff !== 0) return pDiff;
    const dueDiff = a.dueDate.localeCompare(b.dueDate);
    if (dueDiff !== 0) return dueDiff;
    // Final tie-break must be anti-symmetric: comparing only `a` against a constant
    // produced an inconsistent comparator whenever two tasks shared dueDate/createdAt.
    return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
  });
}

export function getDueMistakes(mistakes: Mistake[], todayKey: string): Mistake[] {
  return mistakes
    .filter((item) => item.nextReviewDate <= todayKey && item.mastery < 3)
    .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate) || a.mastery - b.mastery || a.id.localeCompare(b.id));
}

export function getStreakDays(sessions: AppState["sessions"], todayKey: string): number {
  const activeDates = new Set(sessions.filter((s) => s.minutes > 0).map((s) => s.date));
  let cursor = activeDates.has(todayKey) ? todayKey : addDaysKey(todayKey, -1);
  let streak = 0;
  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = addDaysKey(cursor, -1);
    if (streak > 3650) break;
  }
  return streak;
}

export function getTodayStats(state: AppState, todayKey = toDateKey(new Date())) {
  const todaySessions = state.sessions.filter((s) => s.date === todayKey);
  const focusMinutes = todaySessions.reduce((sum, s) => sum + s.minutes, 0);
  const todayTasks = state.tasks.filter((t) => t.dueDate <= todayKey);
  const todayCompleted = todayTasks.filter((t) => t.completed).length;
  const dueMistakes = getDueMistakes(state.mistakes, todayKey);
  const completedAll = state.tasks.filter((t) => t.completed).length;
  const taskCompletionRate = state.tasks.length === 0 ? 0 : Math.round((completedAll / state.tasks.length) * 100);
  const examDays = Math.max(0, daysBetween(todayKey, state.profile.examDate));

  return {
    focusMinutes,
    focusSessions: todaySessions.length,
    focusGoal: state.profile.dailyFocusGoalMinutes,
    goalPercent: Math.min(100, Math.round((focusMinutes / state.profile.dailyFocusGoalMinutes) * 100)),
    todayTaskCount: todayTasks.length,
    todayCompleted,
    taskPercent: todayTasks.length === 0 ? 0 : Math.round((todayCompleted / todayTasks.length) * 100),
    dueMistakeCount: dueMistakes.length,
    reviewMistakeCount: state.mistakes.filter((m) => m.mastery < 3).length,
    streakDays: getStreakDays(state.sessions, todayKey),
    examDays,
    taskCompletionRate,
  };
}

export function getRollingWeekSeries(state: AppState, todayKey = toDateKey(new Date())) {
  return Array.from({ length: 7 }, (_, index) => {
    const dateKey = addDaysKey(todayKey, index - 6);
    const date = parseDateKey(dateKey);
    const sessions = state.sessions.filter((s) => s.date === dateKey);
    return {
      dateKey,
      label: `周${WEEKDAY_SHORT[date.getDay()]}`,
      dayLabel: `${date.getMonth() + 1}/${date.getDate()}`,
      minutes: sessions.reduce((sum, s) => sum + s.minutes, 0),
      count: sessions.length,
    };
  });
}

export function getSubjectBreakdown(state: AppState, todayKey = toDateKey(new Date()), days = 7) {
  const startKey = addDaysKey(todayKey, -(days - 1));
  const totals = new Map<Subject, number>();
  for (const session of state.sessions) {
    if (session.date >= startKey && session.date <= todayKey) {
      totals.set(session.subject, (totals.get(session.subject) ?? 0) + session.minutes);
    }
  }
  const totalMinutes = Array.from(totals.values()).reduce((a, b) => a + b, 0);
  return Array.from(totals.entries())
    .map(([subject, minutes]) => ({
      subject,
      minutes,
      percent: totalMinutes === 0 ? 0 : Math.round((minutes / totalMinutes) * 100),
      color: SUBJECT_META[subject].color,
    }))
    .sort((a, b) => b.minutes - a.minutes);
}

export interface HeatmapCell {
  dateKey: string;
  minutes: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export function getHeatmapWeeks(state: AppState, todayKey = toDateKey(new Date()), weeks = 14): HeatmapCell[][] {
  const today = parseDateKey(todayKey);
  const mondayOffset = (today.getDay() + 6) % 7;
  const endKey = addDaysKey(todayKey, 6 - mondayOffset);
  const startKey = addDaysKey(endKey, -(weeks * 7 - 1));
  const minutesByDate = new Map<string, number>();
  for (const session of state.sessions) {
    minutesByDate.set(session.date, (minutesByDate.get(session.date) ?? 0) + session.minutes);
  }

  const result: HeatmapCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const column: HeatmapCell[] = [];
    for (let d = 0; d < 7; d++) {
      const dateKey = addDaysKey(startKey, w * 7 + d);
      const minutes = dateKey > todayKey ? 0 : (minutesByDate.get(dateKey) ?? 0);
      const level: 0 | 1 | 2 | 3 | 4 = minutes === 0 ? 0 : minutes < 45 ? 1 : minutes < 90 ? 2 : minutes < 150 ? 3 : 4;
      column.push({ dateKey, minutes, level });
    }
    result.push(column);
  }
  return result;
}

export function getExamCountdownText(examDate: string, todayKey = toDateKey(new Date())) {
  const diff = daysBetween(todayKey, examDate);
  if (diff < 0) return `已过去 ${Math.abs(diff)} 天`;
  if (diff === 0) return "就是今天";
  return `还有 ${diff} 天`;
}

export const POMODORO_PRESETS = [
  { id: "pomodoro", label: "标准专注", focus: 25 * 60, rest: 5 * 60, mode: "pomodoro" as const },
  { id: "long", label: "长时专注", focus: 45 * 60, rest: 10 * 60, mode: "long" as const },
  { id: "sprint", label: "短时专注", focus: 15 * 60, rest: 3 * 60, mode: "custom" as const },
] as const;
