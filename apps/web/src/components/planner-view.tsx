"use client";

import { useMemo, useState } from "react";
import { Add, ArrowRight, InformationFilled, TrashCan, WarningFilled } from "@/components/icons";
import {
  SUBJECTS,
  addDaysKey,
  buildWeeklyPlan,
  formatLongDate,
  formatMinutes,
  formatShortDate,
  nowIso,
  studyPlanSchema,
  toDateKey,
  weeklyPlanToTasks,
  type StudyPlan,
  type Subject,
  type SubjectGoal,
} from "@study/core";
import { notifyToast } from "@/lib/timer-store";
import { useStudy } from "./study-provider";
import { PageHeader, Tag } from "./ui";

const STRATEGIES = [
  { value: "steady", label: "均衡分配", description: "按目标分差比例分配各科时间" },
  { value: "foundation", label: "基础优先", description: "提高当前分数较低科目的权重" },
  { value: "sprint", label: "限时训练", description: "侧重分差较大的科目，多安排限时套卷" },
] as const;

const FALLBACK_GOALS: SubjectGoal[] = [
  { subject: "数学", currentScore: 90, targetScore: 115 },
  { subject: "英语", currentScore: 105, targetScore: 120 },
  { subject: "物理", currentScore: 65, targetScore: 80 },
];

function clampScore(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(150, Math.round(parsed)));
}

export function PlannerView() {
  const { state, store, setSettingsOpen, setView } = useStudy();
  const [goals, setGoals] = useState<SubjectGoal[]>(state.studyPlan?.subjects ?? FALLBACK_GOALS);
  const [weeklyMinutes, setWeeklyMinutes] = useState(state.studyPlan?.weeklyMinutes ?? 300);
  const [strategy, setStrategy] = useState<StudyPlan["strategy"]>(state.studyPlan?.strategy ?? "steady");
  const [applied, setApplied] = useState(false);
  const [lastPlanStamp, setLastPlanStamp] = useState(state.studyPlan?.updatedAt ?? null);
  const todayKey = toDateKey(new Date());

  // Keep the editor aligned with cloud/local remote updates (e.g. sign-in bootstrap)
  // so applying a plan never overwrites a freshly loaded plan with stale defaults.
  if (state.studyPlan?.updatedAt !== lastPlanStamp) {
    setLastPlanStamp(state.studyPlan?.updatedAt ?? null);
    if (state.studyPlan) {
      setGoals(state.studyPlan.subjects);
      setWeeklyMinutes(state.studyPlan.weeklyMinutes);
      setStrategy(state.studyPlan.strategy);
      setApplied(false);
    }
  }
  const recentStart = addDaysKey(todayKey, -6);
  const recentMinutes = state.sessions
    .filter((session) => session.date >= recentStart && session.date <= todayKey)
    .reduce((sum, session) => sum + session.minutes, 0);
  const suggestedMinutes = Math.min(900, Math.max(120, Math.round(recentMinutes / 25) * 25));

  const plan = useMemo<StudyPlan>(() => ({
    subjects: goals,
    weeklyMinutes,
    strategy,
    lastAppliedWeek: state.studyPlan?.lastAppliedWeek ?? null,
    updatedAt: state.studyPlan?.updatedAt ?? nowIso(),
  }), [goals, state.studyPlan, strategy, weeklyMinutes]);
  const validation = studyPlanSchema.safeParse(plan);
  const weekly = useMemo(() => buildWeeklyPlan(plan, state.profile.examDate), [plan, state.profile.examDate]);
  const drafts = useMemo(
    () => weeklyPlanToTasks(plan, weekly, state.profile.examName),
    [plan, weekly, state.profile.examName],
  );
  const examPassed = state.profile.examDate < todayKey;
  const topPriority = weekly.subjects[0];
  const currentWeekApplied = state.studyPlan?.lastAppliedWeek === weekly.weekStart;

  const updateGoal = (index: number, patch: Partial<SubjectGoal>) => {
    setApplied(false);
    setGoals((previous) => previous.map((goal, goalIndex) => goalIndex === index ? { ...goal, ...patch } : goal));
  };

  const addGoal = () => {
    const subject = SUBJECTS.find((item) => !goals.some((goal) => goal.subject === item));
    if (!subject || goals.length >= 6) return;
    setApplied(false);
    setGoals((previous) => [...previous, { subject, currentScore: 60, targetScore: 80 }]);
  };

  const applyPlan = () => {
    if (!validation.success || examPassed) return;
    const created = store.applyWeeklyPlan(plan);
    setApplied(true);
    notifyToast(created > 0 ? `已添加 ${created} 项周计划任务` : "本周任务已更新，已完成进度保持不变");
  };

  return (
    <div className="view-enter space-y-4">
      <PageHeader
        title="周计划"
        meta={`${formatShortDate(weekly.weekStart)} 所在周 · 距 ${state.profile.examName} 还有 ${weekly.daysLeft} 天`}
        actions={
          <button type="button" className="btn btn-outline" onClick={() => setSettingsOpen(true)}>
            修改考试日期
          </button>
        }
      />

      {examPassed ? (
        <div role="alert" className="inline-note inline-note-error flex-col sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2.5">
            <WarningFilled size={18} className="shrink-0 text-danger" aria-hidden="true" />
            <span>考试日期（{formatLongDate(state.profile.examDate)}）已过去。请先更新考试日期，再生成新的周计划。</span>
          </span>
          <button type="button" className="btn btn-outline shrink-0" onClick={() => setSettingsOpen(true)}>更新考试日期</button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <section className="section-block min-w-0 xl:col-span-5" aria-labelledby="goal-input-title">
          <div className="section-head">
            <h2 id="goal-input-title" className="section-title">科目分数</h2>
            <span className="text-xs text-ink-3">满分按 150 分计</span>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-[minmax(0,1fr)_64px_64px_44px] gap-2 text-xs font-medium text-ink-2 sm:grid-cols-[minmax(0,1fr)_76px_76px_44px]">
              <span>科目</span><span>当前分</span><span>目标分</span><span className="sr-only">操作</span>
            </div>
            {goals.map((goal, index) => (
              <div key={`${goal.subject}-${index}`} className="grid grid-cols-[minmax(0,1fr)_64px_64px_44px] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_76px_76px_44px]">
                <label className="sr-only" htmlFor={`goal-subject-${index}`}>第 {index + 1} 行科目</label>
                <select
                  id={`goal-subject-${index}`}
                  className="input min-w-0 px-2"
                  value={goal.subject}
                  onChange={(event) => updateGoal(index, { subject: event.target.value as Subject })}
                >
                  {SUBJECTS.filter((subject) => subject === goal.subject || !goals.some((item) => item.subject === subject)).map((subject) => (
                    <option key={subject} value={subject}>{subject}</option>
                  ))}
                </select>
                <label className="sr-only" htmlFor={`goal-current-${index}`}>{goal.subject}当前分数</label>
                <input
                  id={`goal-current-${index}`}
                  type="number"
                  min={0}
                  max={150}
                  className="input min-w-0 px-2 text-center tabular"
                  value={goal.currentScore}
                  onChange={(event) => updateGoal(index, { currentScore: clampScore(event.target.value) })}
                />
                <label className="sr-only" htmlFor={`goal-target-${index}`}>{goal.subject}目标分数</label>
                <input
                  id={`goal-target-${index}`}
                  type="number"
                  min={0}
                  max={150}
                  className="input min-w-0 px-2 text-center tabular"
                  value={goal.targetScore}
                  onChange={(event) => updateGoal(index, { targetScore: clampScore(event.target.value) })}
                />
                <button
                  type="button"
                  className="btn btn-tertiary btn-icon text-ink-2"
                  disabled={goals.length === 1}
                  onClick={() => { setApplied(false); setGoals((previous) => previous.filter((_, goalIndex) => goalIndex !== index)); }}
                  aria-label={`移除${goal.subject}`}
                  title={`移除${goal.subject}`}
                >
                  <TrashCan size={16} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-outline mt-3 w-full" disabled={goals.length >= 6} onClick={addGoal}>
            <Add size={16} aria-hidden="true" /> {goals.length >= 6 ? "最多规划 6 个科目" : "添加科目"}
          </button>

          <div className="mt-4 border-t border-line pt-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <label htmlFor="weekly-minutes" className="label !mb-0">每周可投入时间</label>
              <p className="text-lg font-semibold text-ink tabular">{formatMinutes(weeklyMinutes)}</p>
            </div>
            <div className="mt-2">
              <input
                id="weekly-minutes"
                type="range"
                min={120}
                max={900}
                step={25}
                value={Math.min(900, weeklyMinutes)}
                onChange={(event) => { setApplied(false); setWeeklyMinutes(Number(event.target.value)); }}
                className="w-full"
                aria-valuetext={`${weeklyMinutes} 分钟，${formatMinutes(weeklyMinutes)}`}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
              <span>2 小时</span>
              <button
                type="button"
                className="btn btn-tertiary px-2 text-xs"
                onClick={() => { setApplied(false); setWeeklyMinutes(suggestedMinutes); }}
              >
                参考近 7 天投入（{formatMinutes(recentMinutes)}）
              </button>
              <span>15 小时</span>
            </div>
          </div>

          <fieldset className="mt-4 border-t border-line pt-4">
            <legend className="pr-2 text-sm font-semibold text-ink">分配策略</legend>
            <div className="mt-3 space-y-2">
              {STRATEGIES.map((item) => {
                const selected = strategy === item.value;
                return (
                  <label
                    key={item.value}
                    data-active={selected}
                    className="choice-card"
                  >
                    <input
                      type="radio"
                      name="plan-strategy"
                      value={item.value}
                      checked={selected}
                      onChange={() => { setApplied(false); setStrategy(item.value); }}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--p-color-bg-fill-emphasis)]"
                    />
                    <span>
                      <span className="block text-sm font-medium text-ink">{item.label}</span>
                      <span className="mt-0.5 block text-xs leading-5 text-ink-2">{item.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </section>

        <div className="min-w-0 space-y-4 xl:col-span-7">
          <section className="section-block" aria-labelledby="week-plan-title">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
              <div>
                <h2 id="week-plan-title" className="section-title">本周时间分配</h2>
                <p className="mt-1 text-xs text-ink-2">剩余 {weekly.weeksLeft} 个学习周 · 距考试 {weekly.daysLeft} 天</p>
              </div>
              <div className="sm:text-right">
                <p className="text-2xl font-semibold text-ink tabular">{weekly.totalPomodoros} 个番茄</p>
                <p className="mt-1 text-xs text-ink-2 tabular">合计 {formatMinutes(weekly.totalMinutes)}（{weekly.totalMinutes} 分钟）</p>
              </div>
            </div>

            {!validation.success ? (
              <div className="inline-note inline-note-error mt-4" role="alert">
                请检查分数范围（0–150 分）与每周可投入时间（至少 120 分钟）。
              </div>
            ) : null}

            <div className="mt-4 overflow-x-auto">
              <table className="data-table min-w-[480px]">
                <thead>
                  <tr>
                    <th scope="col">科目</th>
                    <th scope="col" className="text-right">目标差距</th>
                    <th scope="col" className="text-right">番茄数</th>
                    <th scope="col" className="text-right">分配时长</th>
                    <th scope="col" className="text-right">占比</th>
                  </tr>
                </thead>
                <tbody>
                  {weekly.subjects.map((item, index) => (
                    <tr key={item.subject}>
                      <th scope="row" className="font-medium text-ink">
                        <span className="inline-flex items-center gap-2.5">
                          {item.subject}
                          {index === 0 ? <Tag tone="emphasis">优先</Tag> : null}
                        </span>
                      </th>
                      <td className="text-right tabular text-ink-2">{item.gap} 分</td>
                      <td className="text-right tabular font-medium">{item.pomodoros}</td>
                      <td className="text-right tabular text-ink-2">{formatMinutes(item.minutes)}</td>
                      <td className="text-right tabular font-medium">{item.percent}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="inline-note mt-4">
              <InformationFilled size={18} className="shrink-0 text-brand-ink" aria-hidden="true" />
              <p>
                {topPriority ? `${topPriority.subject} 的目标差距最大，分配 ${topPriority.pomodoros} 个番茄。` : "请先添加科目。"}
                分配结果基于当前分差计算，可结合完成情况在下周重新调整。
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <button type="button" className="btn btn-primary" disabled={!validation.success || examPassed} onClick={applyPlan}>
                {currentWeekApplied ? "更新本周学习任务" : "加入学习任务"}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setView("tasks")}>
                查看学习任务 <ArrowRight size={16} aria-hidden="true" />
              </button>
              {applied || currentWeekApplied ? <Tag tone="success">本周已加入</Tag> : null}
            </div>
          </section>
        </div>
      </div>

      <section className="section-block" aria-labelledby="action-preview-title">
        <div className="section-head">
          <div>
            <h2 id="action-preview-title" className="section-title">任务预览</h2>
            <p className="mt-1 text-xs text-ink-2">加入后不会覆盖同周任务的已完成进度</p>
          </div>
          <span className="text-xs text-ink-2 tabular">{drafts.length} 项任务</span>
        </div>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="任务预览表，可横向滚动">
          <table className="data-table min-w-[680px]">
            <thead>
              <tr>
                <th scope="col">任务内容</th>
                <th scope="col">科目</th>
                <th scope="col">截止日期</th>
                <th scope="col" className="text-right">预计番茄</th>
              </tr>
            </thead>
            <tbody>
              {drafts.map((task) => (
                <tr key={task.id}>
                  <th scope="row" className="max-w-md font-medium text-ink">
                    <p className="font-medium text-ink">{task.title}</p>
                    {task.notes ? <p className="mt-1 truncate text-xs font-normal text-ink-3">{task.notes}</p> : null}
                  </th>
                  <td className="text-ink-2">{task.subject}</td>
                  <td className="text-ink-2 tabular">{formatShortDate(task.dueDate)}</td>
                  <td className="text-right font-medium tabular">{task.estimatedPomodoros}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
