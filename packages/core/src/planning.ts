import { addDaysKey, daysBetween, toDateKey } from "./date";
import type { StudyPlan, Subject, Task, WeeklyPlan } from "./schemas";

type WeeklyTaskDraft = Pick<Task, "title" | "subject" | "priority" | "kind" | "dueDate" | "estimatedPomodoros" | "notes"> & { id: string };

export function getWeekStartKey(fromDate: Date = new Date()): string {
  const todayKey = toDateKey(fromDate);
  const day = new Date(`${todayKey}T12:00:00`).getDay();
  return addDaysKey(todayKey, day === 0 ? -6 : 1 - day);
}

function allocatePomodoros(plan: StudyPlan): Map<Subject, number> {
  const total = Math.max(plan.subjects.length, Math.round(plan.weeklyMinutes / 25));
  const weighted = plan.subjects.map((goal) => {
    const gap = Math.max(0, goal.targetScore - goal.currentScore);
    const base = gap > 0 ? gap : 0.5;
    const weight = plan.strategy === "foundation"
      ? base + Math.max(0, 100 - goal.currentScore) / 20
      : plan.strategy === "sprint"
        ? Math.pow(base, 1.35)
        : base;
    return { subject: goal.subject, weight };
  });
  const weightTotal = weighted.reduce((sum, item) => sum + item.weight, 0) || 1;
  const quotas = weighted.map((item) => {
    const exact = (item.weight / weightTotal) * total;
    return { ...item, count: Math.floor(exact), remainder: exact - Math.floor(exact) };
  });
  let remaining = total - quotas.reduce((sum, item) => sum + item.count, 0);
  for (const item of [...quotas].sort((a, b) => b.remainder - a.remainder)) {
    if (remaining <= 0) break;
    item.count += 1;
    remaining -= 1;
  }
  return new Map(quotas.map((item) => [item.subject, item.count]));
}

export function buildWeeklyPlan(
  plan: StudyPlan,
  examDate: string,
  fromDate: Date = new Date(),
): WeeklyPlan {
  const todayKey = toDateKey(fromDate);
  const weekStart = getWeekStartKey(fromDate);
  const daysLeft = Math.max(0, daysBetween(todayKey, examDate));
  const weeksLeft = Math.max(1, Math.ceil(daysLeft / 7));
  const allocation = allocatePomodoros(plan);
  const allocatedTotal = Array.from(allocation.values()).reduce((sum, count) => sum + count, 0);
  const goals = [...plan.subjects].sort(
    (a, b) => (b.targetScore - b.currentScore) - (a.targetScore - a.currentScore),
  );

  const subjects = goals.map((goal) => {
    const pomodoros = allocation.get(goal.subject) ?? 1;
    return {
      ...goal,
      gap: Math.max(0, goal.targetScore - goal.currentScore),
      pomodoros,
      minutes: pomodoros * 25,
      percent: Math.round((pomodoros / allocatedTotal) * 100),
    };
  });

  return {
    weekStart,
    daysLeft,
    weeksLeft,
    totalGap: subjects.reduce((sum, item) => sum + item.gap, 0),
    totalPomodoros: subjects.reduce((sum, item) => sum + item.pomodoros, 0),
    totalMinutes: subjects.reduce((sum, item) => sum + item.minutes, 0),
    subjects,
  };
}

export function weeklyPlanToTasks(
  plan: StudyPlan,
  weekly: WeeklyPlan,
  profileExamName: string,
): WeeklyTaskDraft[] {
  const action = plan.strategy === "sprint" ? "限时训练与订正" : plan.strategy === "foundation" ? "基础专题过关" : "专题复盘与练习";
  const tasks: WeeklyTaskDraft[] = [];
  let globalIndex = 0;

  for (const item of weekly.subjects) {
    let remaining = item.pomodoros;
    let chunk = 0;
    while (remaining > 0) {
      const estimatedPomodoros = Math.min(8, remaining);
      const dueOffset = Math.min(6, Math.floor((globalIndex * 7) / Math.max(1, weekly.totalPomodoros)));
      tasks.push({
        id: `week-plan-${weekly.weekStart}-${item.subject}-${chunk}`,
        title: `${item.subject}｜${action}${weekly.subjects.length > 1 && chunk > 0 ? `（${chunk + 1}）` : ""}`,
        subject: item.subject,
        priority: item.gap >= 15 ? "high" : item.gap > 0 ? "medium" : "low",
        kind: plan.strategy === "sprint" ? "paper" : "review",
        dueDate: addDaysKey(weekly.weekStart, dueOffset),
        estimatedPomodoros,
        notes: `${profileExamName}目标倒推 · 当前 ${item.currentScore} 分 → 目标 ${item.targetScore} 分。完成后记录最容易卡住的一个考点。`,
      });
      remaining -= estimatedPomodoros;
      chunk += 1;
      globalIndex += estimatedPomodoros;
    }
  }
  return tasks;
}
