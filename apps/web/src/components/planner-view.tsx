"use client";

import { useMemo, useState } from "react";
import { ArrowRight, CalendarCheck, CheckCircle, Info, Plus, Target, Trash } from "@phosphor-icons/react";
import {
  SUBJECTS,
  SUBJECT_META,
  addDaysKey,
  buildWeeklyPlan,
  formatLongDate,
  formatMinutes,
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

const STRATEGIES = [
  { value: "steady", label: "稳态推进", description: "按目标分差分配，保持各科节奏" },
  { value: "foundation", label: "基础优先", description: "向当前基础薄弱的科目适度倾斜" },
  { value: "sprint", label: "考前冲刺", description: "扩大高分差权重，生成限时训练" },
] as const;

const FALLBACK_GOALS: SubjectGoal[] = [
  { subject: "数学", currentScore: 90, targetScore: 115 },
  { subject: "英语", currentScore: 105, targetScore: 120 },
  { subject: "物理", currentScore: 65, targetScore: 80 },
];

export function PlannerView() {
  const { state, store, setSettingsOpen, setView } = useStudy();
  const [goals, setGoals] = useState<SubjectGoal[]>(state.studyPlan?.subjects ?? FALLBACK_GOALS);
  const [weeklyMinutes, setWeeklyMinutes] = useState(state.studyPlan?.weeklyMinutes ?? 300);
  const [strategy, setStrategy] = useState<StudyPlan["strategy"]>(state.studyPlan?.strategy ?? "steady");
  const [applied, setApplied] = useState(false);
  const todayKey = toDateKey(new Date());
  const recentStart = addDaysKey(todayKey, -6);
  const recentMinutes = state.sessions
    .filter((session) => session.date >= recentStart && session.date <= todayKey)
    .reduce((sum, session) => sum + session.minutes, 0);
  const suggestedMinutes = Math.min(1800, Math.max(120, Math.round(recentMinutes / 25) * 25));

  const plan = useMemo<StudyPlan>(() => ({
    subjects: goals,
    weeklyMinutes,
    strategy,
    lastAppliedWeek: state.studyPlan?.lastAppliedWeek ?? null,
    updatedAt: state.studyPlan?.updatedAt ?? nowIso(),
  }), [goals, state.studyPlan, strategy, weeklyMinutes]);
  const validation = studyPlanSchema.safeParse(plan);
  const weekly = useMemo(
    () => buildWeeklyPlan(plan, state.profile.examDate),
    [plan, state.profile.examDate],
  );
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
    notifyToast(created > 0 ? `已把 ${created} 项本周行动加入学习任务` : "本周计划已更新，已完成进度保持不变");
  };

  return (
    <div className="space-y-8 view-enter">
      <section className="flex flex-col justify-between gap-5 border-b border-line-strong pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="kicker text-accent">GOAL TO WEEK · 目标倒推</p>
          <h2 className="mt-2.5 font-display text-4xl font-semibold leading-tight tracking-tight text-ink sm:text-5xl">把分差，摊进本周。</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-2">不做空泛的分数承诺。只根据目标差距、可用时间与备考策略，算出下一周具体做什么。</p>
        </div>
        <button type="button" className="btn btn-outline w-fit shrink-0" onClick={() => setSettingsOpen(true)}>
          <Target size={17} /> {state.profile.examName} · {formatLongDate(state.profile.examDate)}
        </button>
      </section>

      {examPassed ? (
        <div role="alert" className="flex flex-col gap-3 border-l-2 border-accent bg-accent-soft px-4 py-3 text-sm text-ink sm:flex-row sm:items-center sm:justify-between">
          <span>考试日期已经过去。更新考试日期后，再生成新的周计划。</span>
          <button type="button" className="btn btn-outline w-fit" onClick={() => setSettingsOpen(true)}>更新日期</button>
        </div>
      ) : null}

      <div className="grid items-start gap-8 xl:grid-cols-12">
        <section className="editorial-block xl:col-span-5" aria-labelledby="goal-input-title">
          <div className="editorial-block-head">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-3">STEP 01 · 坐标标定</p>
              <h3 id="goal-input-title" className="mt-0.5 font-display text-2xl font-semibold text-ink">标记起点与目标</h3>
            </div>
            <span className="text-xs text-ink-3">满分按 150 分估算</span>
          </div>

          <div className="mt-5 space-y-3">
            <div className="grid grid-cols-[minmax(0,1fr)_72px_72px_40px] gap-2 px-1 font-mono text-[11px] text-ink-3 sm:grid-cols-[minmax(0,1fr)_82px_82px_40px]">
              <span>科目</span><span>当前</span><span>目标</span><span className="sr-only">操作</span>
            </div>
            {goals.map((goal, index) => (
              <div key={`${goal.subject}-${index}`} className="grid grid-cols-[minmax(0,1fr)_72px_72px_40px] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_82px_82px_40px]">
                <label className="sr-only" htmlFor={`goal-subject-${index}`}>第 {index + 1} 门科目</label>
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
                <input id={`goal-current-${index}`} type="number" min={0} max={150} className="input min-w-0 px-2 text-center tabular" value={goal.currentScore} onChange={(event) => updateGoal(index, { currentScore: Math.max(0, Math.min(150, Number(event.target.value))) })} />
                <label className="sr-only" htmlFor={`goal-target-${index}`}>{goal.subject}目标分数</label>
                <input id={`goal-target-${index}`} type="number" min={0} max={150} className="input min-w-0 px-2 text-center tabular" value={goal.targetScore} onChange={(event) => updateGoal(index, { targetScore: Math.max(0, Math.min(150, Number(event.target.value))) })} />
                <button type="button" className="btn btn-ghost min-h-[44px] min-w-[40px] p-2" disabled={goals.length === 1} onClick={() => { setApplied(false); setGoals((previous) => previous.filter((_, goalIndex) => goalIndex !== index)); }} aria-label={`移除${goal.subject}`}>
                  <Trash size={17} />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-ghost mt-3 min-h-[44px] w-full rounded-xl border border-dashed border-line-strong" disabled={goals.length >= 6} onClick={addGoal}>
            <Plus size={16} /> {goals.length >= 6 ? "最多规划 6 门科目" : "添加一门科目"}
          </button>

          <div className="mt-7 border-t border-line-strong pt-6">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-3">STEP 02 · 时间预算</p>
                <label htmlFor="weekly-minutes" className="mt-1 block text-sm font-semibold">每周可投入</label>
              </div>
              <p className="serif-num text-4xl leading-none text-brand">{formatMinutes(weeklyMinutes)}</p>
            </div>
            <input id="weekly-minutes" type="range" min={120} max={900} step={25} value={Math.min(900, weeklyMinutes)} onChange={(event) => { setApplied(false); setWeeklyMinutes(Number(event.target.value)); }} className="mt-6 h-2 w-full cursor-pointer" aria-valuetext={`${weeklyMinutes} 分钟`} />
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-ink-3">
              <span className="font-mono">2H</span>
              <button type="button" className="min-h-[44px] underline decoration-line-strong underline-offset-4 hover:text-brand" onClick={() => { setApplied(false); setWeeklyMinutes(suggestedMinutes); }}>按近 7 天实际投入 {formatMinutes(recentMinutes)} 设置</button>
              <span className="font-mono">15H</span>
            </div>
          </div>

          <fieldset className="mt-5 border-t border-line-strong pt-5">
            <legend className="pr-2 font-display text-xl font-semibold">选择备考策略</legend>
            <div className="mt-2 space-y-2">
              {STRATEGIES.map((item) => (
                <label key={item.value} className={`flex min-h-[56px] cursor-pointer items-start gap-3 rounded-2xl border px-3.5 py-3 transition-colors ${strategy === item.value ? "border-brand bg-brand-soft/60" : "border-line hover:border-line-strong"}`}>
                  <input type="radio" name="plan-strategy" value={item.value} checked={strategy === item.value} onChange={() => { setApplied(false); setStrategy(item.value); }} className="mt-1 accent-[var(--brand)]" />
                  <span><span className="block text-sm font-semibold">{item.label}</span><span className="mt-0.5 block text-xs leading-5 text-ink-3">{item.description}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        <section className="hero-plate xl:col-span-7" aria-labelledby="week-plan-title">
          <div className="relative z-10 p-6 sm:p-9">
            <div className="flex flex-wrap items-start justify-between gap-5 border-b border-[var(--plate-line)] pb-6">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--plate-amber)]">WEEKLY ALLOCATION · {weekly.weekStart}</p>
                <h3 id="week-plan-title" className="mt-2 font-display text-3xl font-semibold tracking-tight text-[var(--plate-ink)] sm:text-4xl">本周学习配时</h3>
                <p className="mt-2 text-sm text-[var(--plate-muted)]">距考试 {weekly.daysLeft} 天 · 约 {weekly.weeksLeft} 个学习周</p>
              </div>
              <div className="text-left sm:text-right">
                <p className="serif-num text-7xl leading-none text-[var(--plate-ink)]">{weekly.totalPomodoros}</p>
                <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-[var(--plate-muted)]">个番茄 · {formatMinutes(weekly.totalMinutes)}</p>
              </div>
            </div>

            <div className="mt-7 space-y-5">
              {weekly.subjects.map((item, index) => (
                <div key={item.subject}>
                  <div className="flex items-end justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--plate-ink)]">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: SUBJECT_META[item.subject].color }} aria-hidden="true" />
                      {item.subject}
                      <span className="font-normal text-[var(--plate-muted)]">差距 {item.gap} 分</span>
                    </div>
                    <p className="font-mono text-xs text-[var(--plate-ink)] tabular">{item.pomodoros} × 25 MIN</p>
                  </div>
                  <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${item.subject}占本周计划 ${item.percent}%`}>
                    <div className={`h-full rounded-full transition-[width] duration-300 ${index === 0 ? "bg-[var(--plate-accent)]" : "bg-[var(--plate-ink)] opacity-85"}`} style={{ width: `${item.percent}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-8 flex gap-3 border-t border-[var(--plate-line)] pt-5 text-sm leading-6 text-[var(--plate-muted)]">
              <Info size={18} className="mt-1 shrink-0 text-[var(--plate-amber)]" />
              <p>{topPriority ? `${topPriority.subject}的目标差距最大，先分配 ${topPriority.pomodoros} 个番茄。` : "先添加科目。"} 配时是行动建议，不是提分保证；下周可根据完成情况重新调整。</p>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button type="button" className="btn btn-paper min-h-[48px] flex-1" disabled={!validation.success || examPassed} onClick={applyPlan}>
                {applied || currentWeekApplied ? <CheckCircle size={18} weight="fill" /> : <CalendarCheck size={18} />}
                {currentWeekApplied ? "更新本周任务" : "生成并加入学习任务"}
              </button>
              {applied || currentWeekApplied ? <button type="button" className="btn btn-plate min-h-[48px]" onClick={() => setView("tasks")}>查看任务 <ArrowRight size={17} /></button> : null}
            </div>
          </div>
        </section>
      </div>

      <section className="editorial-block" aria-labelledby="action-preview-title">
        <div className="editorial-block-head">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-3">ACTION LEDGER · 行动预排</p>
            <h3 id="action-preview-title" className="mt-0.5 font-display text-2xl font-semibold text-ink">生成的不只是时长，而是行动</h3>
          </div>
          <p className="font-mono text-xs text-ink-3">{drafts.length} 项 · 自动分散到本周</p>
        </div>
        <ol className="hairline-divide">
          {drafts.map((task, index) => (
            <li key={task.id} className="grid gap-2 py-4 sm:grid-cols-[44px_minmax(0,1fr)_130px_110px] sm:items-center">
              <span className="serif-num text-2xl leading-none text-ink-3">{String(index + 1).padStart(2, "0")}</span>
              <div className="min-w-0"><p className="text-sm font-semibold text-ink">{task.title}</p><p className="mt-1 truncate text-xs text-ink-3">{task.notes}</p></div>
              <p className="font-mono text-xs text-ink-2 tabular sm:text-right">{task.dueDate.slice(5).replace("-", "/")} 前</p>
              <p className="flex items-center gap-1.5 font-mono text-xs text-ink-2 tabular"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: SUBJECT_META[task.subject].color }} aria-hidden="true" />{task.estimatedPomodoros} 个番茄</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
