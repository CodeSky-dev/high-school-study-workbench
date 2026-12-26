"use client";

import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarBlank,
  CheckCircle,
  Fire,
  Plus,
  Sparkle,
  Timer,
} from "@phosphor-icons/react";
import {
  PERIODS,
  SUBJECTS,
  WEEKDAY_FULL,
  getDueMistakes,
  getGreeting,
  getTodayStats,
  parseDateKey,
  sortTasks,
  toDateKey,
  type Subject,
} from "@study/core";
import { useStudy } from "./study-provider";
import { PlateCorners, ProgressRing, SubjectBadge } from "./ui";
import { TaskRow } from "./task-row";

function useNowMinute(): Date {
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function currentPeriodId(now: Date): string | null {
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  for (const period of PERIODS) {
    const [start = "", end = ""] = period.time.split("–");
    if (hhmm >= start && hhmm <= end) return period.id;
  }
  return null;
}

export function TodayView() {
  const { state, store, setView, setEditingTask, setReviewingMistake, startFocusForTask } = useStudy();
  const now = useNowMinute();
  const todayKey = toDateKey(now);
  const stats = getTodayStats(state, todayKey);
  const dueMistakes = getDueMistakes(state.mistakes, todayKey);
  const activeTasks = sortTasks(
    state.tasks.filter((t) => !t.completed && (t.dueDate <= todayKey || t.priority === "high")),
    todayKey,
  );
  const topTask = activeTasks[0] ?? null;
  const primarySubject: Subject = topTask?.subject ?? "数学";
  const dayOfWeek = now.getDay() === 0 ? 7 : now.getDay();
  const todayCourses = state.courses
    .filter((c) => c.dayOfWeek === dayOfWeek)
    .map((c) => ({ course: c, period: PERIODS.find((p) => p.id === c.periodId) }))
    .filter((entry) => entry.period !== undefined)
    .sort((a, b) => PERIODS.findIndex((p) => p.id === a.course.periodId) - PERIODS.findIndex((p) => p.id === b.course.periodId));
  const activePeriod = currentPeriodId(now);
  const [salutation = "你好", encouragement = ""] = getGreeting(now).split("，");
  const existingReflection = state.reflections.find((r) => r.date === todayKey)?.content ?? "";
  const [quickTitle, setQuickTitle] = useState("");
  const [quickSubject, setQuickSubject] = useState<Subject>(primarySubject);

  const addQuickTask = (event: FormEvent) => {
    event.preventDefault();
    if (!quickTitle.trim()) return;
    store.addTask({ title: quickTitle, subject: quickSubject, priority: "medium", kind: "homework", dueDate: todayKey, estimatedPomodoros: 2 });
    setQuickTitle("");
  };

  return (
    <div className="space-y-8 view-enter">
      {/* Front page plate — 今日头版 */}
      <section className="hero-plate reveal-item" style={{ "--stagger": 0 } as CSSProperties} aria-labelledby="today-anchor-title">
        <PlateCorners />
        <svg
          className="pointer-events-none absolute -right-24 -top-24 h-[520px] w-[520px] text-[var(--plate-muted)] opacity-30"
          viewBox="0 0 500 500"
          fill="none"
          aria-hidden="true"
        >
          <g className="orbit-spin">
            <circle cx="250" cy="250" r="220" stroke="currentColor" strokeWidth="1" strokeDasharray="4 8" />
            <ellipse cx="250" cy="250" rx="220" ry="92" stroke="currentColor" strokeWidth="1" transform="rotate(-24 250 250)" />
            <circle cx="432" cy="166" r="5" fill="var(--plate-accent)" stroke="none" />
          </g>
          <ellipse cx="250" cy="250" rx="95" ry="220" stroke="currentColor" strokeWidth="0.8" transform="rotate(18 250 250)" />
        </svg>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--plate-line)] px-5 py-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--plate-muted)] sm:px-8">
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 bg-[var(--plate-accent)]" aria-hidden="true" />
            DAXUE FRONT PAGE · 今日头版
          </span>
          <span>
            {parseDateKey(todayKey).getMonth() + 1}月{parseDateKey(todayKey).getDate()}日 · {WEEKDAY_FULL[now.getDay()]} · {state.profile.grade}
          </span>
        </div>

        <div className="relative z-10 grid grid-cols-1 items-center gap-8 px-5 py-7 sm:px-8 sm:py-9 lg:grid-cols-12 lg:gap-6">
          <div className="lg:col-span-8">
            <div className="stamp-plate stamp-enter">PRIMARY MERIDIAN · 今日主线</div>
            <h2 id="today-anchor-title" className="mt-5 whitespace-nowrap font-display text-[32px] font-semibold leading-[1.15] tracking-tight text-[var(--plate-ink)] sm:text-5xl">
              {salutation}，{state.profile.studentName}。
            </h2>
            <p className="mt-2.5 max-w-xl text-pretty text-sm leading-relaxed text-[var(--plate-muted)]">
              {encouragement ? `${encouragement} · ` : ""}{state.profile.motto}
            </p>

            <div className="mt-7 border-y border-[var(--plate-line)] py-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--plate-muted)]">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--plate-amber)]">建议先做这一件</span>
                {topTask ? (
                  <span className="font-mono text-[11px]">{topTask.subject} · 预计 {topTask.estimatedPomodoros} 个番茄</span>
                ) : null}
              </div>
              <p className="mt-2.5 text-balance font-display text-[22px] font-semibold leading-snug text-white sm:text-[32px]">
                {topTask ? topTask.title : "今日重点已清空，可以做一次轻松复盘"}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                {topTask ? (
                  <button type="button" className="btn btn-paper min-h-[48px] px-5" onClick={() => startFocusForTask(topTask)}>
                    <Timer size={18} weight="bold" /> 立即专注 25 分钟
                  </button>
                ) : (
                  <button type="button" className="btn btn-paper min-h-[48px] px-5" onClick={() => setEditingTask(null)}>
                    <Plus size={18} weight="bold" /> 安排下一个任务
                  </button>
                )}
                <button type="button" className="btn btn-plate min-h-[48px]" onClick={() => setView("focus")}>
                  打开专注计时器 <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center lg:col-span-4">
            <ProgressRing value={stats.goalPercent} size={216} stroke={7} label="今日专注目标完成度" color="var(--plate-accent)" trackColor="var(--plate-muted)">
              <span className="font-mono text-[10px] tracking-[0.16em] text-[var(--plate-muted)]">今日专注</span>
              <span className="serif-num mt-1 text-[68px] leading-none text-[var(--plate-ink)]">{stats.focusMinutes}</span>
              <span className="mt-1 font-mono text-[11px] text-[var(--plate-muted)]">/ {stats.focusGoal} MIN</span>
              <span className="mt-2 bg-[var(--plate-accent)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#101a33] tabular">{stats.goalPercent}%</span>
            </ProgressRing>
            <div className="mt-4 flex items-center gap-4 text-center text-xs text-[var(--plate-muted)]">
              <span>已完成 <strong className="font-mono text-white">{stats.focusSessions}</strong> 段专注</span>
              <span className="h-3 w-px bg-[var(--plate-line)]" aria-hidden="true" />
              <span>{state.profile.examName} <strong className="font-mono text-white">{stats.examDays}</strong> 天</span>
            </div>
          </div>
        </div>
      </section>

      {/* Open ledger KPI strip — 通栏数据帐目 */}
      <section
        className="grid grid-cols-2 border-y-2 border-ink bg-[color-mix(in_srgb,var(--surface-elevated)_78%,transparent)] lg:grid-cols-4"
        aria-label="今日关键数据"
      >
        <div className="border-b border-r border-line px-4 py-4 sm:px-6 lg:border-b-0 lg:py-5">
          <div className="flex items-center justify-between text-xs text-ink-3">
            <span className="flex items-center gap-1.5"><Timer size={14} className="text-brand" /> 今日深度专注</span>
            <span className="font-mono text-[10px]">01</span>
          </div>
          <p className="mt-2 flex items-baseline gap-1.5">
            <span className="serif-num text-5xl leading-none">{stats.focusMinutes}</span>
            <span className="text-xs text-ink-3">分钟</span>
          </p>
          <p className="mt-2 text-xs text-ink-3">{stats.focusSessions} 个专注时段已记录</p>
        </div>

        <div className="border-b border-line px-4 py-4 sm:px-6 lg:border-b-0 lg:border-r lg:py-5">
          <div className="flex items-center justify-between text-xs text-ink-3">
            <span className="flex items-center gap-1.5"><CheckCircle size={14} className="text-brand" /> 今日待办推进</span>
            <span className="font-mono text-[10px]">02</span>
          </div>
          <p className="mt-2 flex items-baseline gap-1">
            <span className="serif-num text-5xl leading-none">{stats.todayCompleted}</span>
            <span className="serif-num text-3xl leading-none text-ink-3">/{stats.todayTaskCount}</span>
          </p>
          <p className="mt-2 text-xs text-ink-3">完成率 {stats.taskPercent}%</p>
        </div>

        <button
          type="button"
          className="group border-r border-line px-4 py-4 text-left transition-colors hover:bg-accent-soft/60 sm:px-6 lg:py-5"
          onClick={() => dueMistakes[0] && setReviewingMistake(dueMistakes[0])}
        >
          <div className="flex items-center justify-between text-xs text-ink-3">
            <span className="flex items-center gap-1.5"><BookOpen size={14} className="text-accent" /> 到期错题复习</span>
            <span className="font-mono text-[10px]">03</span>
          </div>
          <p className="mt-2 flex items-baseline gap-1.5">
            <span className="serif-num text-5xl leading-none text-accent">{dueMistakes.length}</span>
            <span className="text-xs text-ink-3">题</span>
          </p>
          <p className="mt-2 flex items-center gap-0.5 text-xs font-medium text-accent">点击开始主动回忆 <ArrowUpRight size={13} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></p>
        </button>

        <div className="px-4 py-4 sm:px-6 lg:py-5">
          <div className="flex items-center justify-between text-xs text-ink-3">
            <span className="flex items-center gap-1.5"><Fire size={14} className="text-accent" /> 连续学习天数</span>
            <span className="font-mono text-[10px]">04</span>
          </div>
          <p className="mt-2 flex items-baseline gap-1.5">
            <span className="serif-num text-5xl leading-none">{stats.streakDays}</span>
            <span className="text-xs text-ink-3">天</span>
          </p>
          <p className="mt-2 text-xs text-ink-3">距{state.profile.examName} {stats.examDays} 天</p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        <div className="space-y-9 xl:col-span-7">
          <section className="editorial-block reveal-item" style={{ "--stagger": 1 } as CSSProperties} aria-labelledby="today-tasks-title">
            <div className="editorial-block-head !py-3">
              <div className="flex items-baseline gap-3">
                <h3 id="today-tasks-title" className="font-display text-2xl font-semibold tracking-tight">优先推进</h3>
                <span className="font-mono text-[11px] text-ink-3">{activeTasks.length} 项待完成</span>
              </div>
              <button type="button" className="btn btn-ghost min-h-[38px] px-2 text-xs text-brand" onClick={() => setView("tasks")}>
                全部任务 <ArrowRight size={14} />
              </button>
            </div>

            {activeTasks.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <CheckCircle size={32} className="mx-auto text-brand" weight="light" />
                <p className="mt-3 text-sm font-semibold">今天的任务全部完成了</p>
                <p className="mt-1 text-xs text-ink-3">可以预习明天的内容，或者给自己留半小时放空。</p>
              </div>
            ) : (
              <div className="hairline-divide px-2 sm:px-3">
                {activeTasks.slice(0, 5).map((task) => <TaskRow key={task.id} task={task} compact />)}
              </div>
            )}

            <form onSubmit={addQuickTask} className="mt-2 flex flex-col gap-2 border-y border-line bg-surface/80 p-3 sm:flex-row">
              <label htmlFor="quick-task-input" className="sr-only">快速添加今日任务</label>
              <input
                id="quick-task-input"
                className="input flex-1 !bg-paper"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="快速记一件今天要做的事，回车添加…"
                maxLength={120}
              />
              <div className="flex gap-2">
                <label htmlFor="quick-task-subject" className="sr-only">任务科目</label>
                <select id="quick-task-subject" className="input select !w-auto" value={quickSubject} onChange={(e) => setQuickSubject(e.target.value as Subject)}>
                  {SUBJECTS.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
                <button type="submit" className="btn btn-primary min-h-[44px]" disabled={!quickTitle.trim()}>
                  <Plus size={16} weight="bold" /> 添加
                </button>
              </div>
            </form>
          </section>

          <section className="editorial-block reveal-item" style={{ "--stagger": 2 } as CSSProperties} aria-labelledby="reflection-title">
            <div className="editorial-block-head">
              <div className="flex items-center gap-2">
                <Sparkle size={17} className="text-brand" />
                <h3 id="reflection-title" className="font-display text-2xl font-semibold">晚间三行复盘</h3>
              </div>
              <span className="font-mono text-[10px] text-ink-3">LOCAL NOTES · 自动备份</span>
            </div>
            <ReflectionBox key={`${todayKey}-${existingReflection}`} date={todayKey} initial={existingReflection} />
          </section>
        </div>

        <div className="space-y-9 xl:col-span-5">
          <section className="editorial-block reveal-item" style={{ "--stagger": 1 } as CSSProperties} aria-labelledby="today-schedule-title">
            <div className="editorial-block-head">
              <div className="flex items-center gap-2">
                <CalendarBlank size={17} className="text-brand" />
                <h3 id="today-schedule-title" className="font-display text-2xl font-semibold">今日课程节奏</h3>
              </div>
              <button type="button" className="btn btn-ghost min-h-[36px] px-2 text-xs" onClick={() => setView("schedule")}>课程表 <ArrowRight size={13} /></button>
            </div>
            {todayCourses.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-3">今天没有排入课程，点击上方「课程表」自由安排。</p>
            ) : (
              <ol className="max-h-[330px] divide-y divide-line overflow-y-auto">
                {todayCourses.slice(0, 8).map(({ course, period }) => {
                  const isCurrent = period?.id === activePeriod;
                  return (
                    <li key={course.id} className={`flex items-center justify-between py-3 pl-2 pr-1 text-sm transition-colors ${isCurrent ? "border-l-2 border-brand bg-brand-soft/55 pl-3" : ""}`}>
                      <div className="flex items-center gap-3">
                        <span className="w-12 font-mono text-xs text-ink-3 tabular">{period?.time.slice(0, 5)}</span>
                        <span className="font-medium text-ink">{course.title}</span>
                      </div>
                      <span className={`font-mono text-[11px] ${isCurrent ? "font-semibold text-brand" : "text-ink-3"}`}>
                        {isCurrent ? "● 正在上课" : period?.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section className="editorial-block reveal-item" style={{ "--stagger": 2 } as CSSProperties} aria-labelledby="due-review-title">
            <div className="editorial-block-head">
              <div>
                <p className="kicker text-[10px]">Errata · 勘误复习</p>
                <h3 id="due-review-title" className="mt-0.5 font-display text-2xl font-semibold">错题记忆保鲜</h3>
              </div>
              {dueMistakes.length > 0 ? <span className="chip bg-accent-soft text-accent">{dueMistakes.length} 题到期</span> : null}
            </div>
            {dueMistakes.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-3">今天的到期错题已清零，记忆保持得很稳。</p>
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {dueMistakes.slice(0, 3).map((item, idx) => (
                    <li key={item.id} className="flex items-start justify-between gap-3 py-3.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10px] text-ink-3">{String(idx + 1).padStart(2, "0")}</span>
                          <SubjectBadge subject={item.subject} size="xs" />
                          <span className="font-mono text-[10px] text-ink-3">第 {item.reviewCount + 1} 轮</span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-sm font-semibold leading-snug">{item.title}</p>
                      </div>
                      <button type="button" className="btn btn-outline min-h-[34px] shrink-0 px-2.5 text-xs" onClick={() => setReviewingMistake(item)}>
                        复习
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="pt-4">
                  <button type="button" className="btn btn-primary w-full min-h-[46px]" onClick={() => setReviewingMistake(dueMistakes[0] ?? null)}>
                    开始今日复习（{dueMistakes.length} 题） <ArrowRight size={15} />
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function ReflectionBox({ date, initial }: { date: string; initial: string }) {
  const { store } = useStudy();
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(false);

  return (
    <form className="mt-4" onSubmit={(e) => {
      e.preventDefault();
      store.saveReflection(date, value);
      setSaved(true);
      window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: "今日复盘已保存" } }));
    }}>
      <label htmlFor={`reflection-${date}`} className="sr-only">今日复盘内容</label>
      <textarea
        id={`reflection-${date}`}
        className="input ruled-textarea min-h-[116px] resize-y"
        value={value}
        maxLength={500}
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            store.saveReflection(date, value);
            setSaved(true);
            window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: "今日复盘已保存" } }));
          }
        }}
        placeholder="今天哪道题真正搞懂了？明天第一步先做什么？"
      />
      <div className="mt-2.5 flex items-center justify-between">
        <span className="font-mono text-[11px] text-ink-3">{value.length}/500 · {saved ? "已保存" : "Ctrl+Enter 快速保存"}</span>
        <button type="submit" className="btn btn-outline min-h-[38px] px-3 text-xs">保存复盘</button>
      </div>
    </form>
  );
}
