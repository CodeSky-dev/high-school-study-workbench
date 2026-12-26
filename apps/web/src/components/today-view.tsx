"use client";

import { useEffect, useState, type FormEvent } from "react";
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
import { ProgressRing, SubjectBadge } from "./ui";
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
    <div className="space-y-5 view-enter">
      {/* Hero: single clear anchor for today's focus */}
      <section className="paper-grid overflow-hidden rounded-[24px] bg-[#1f4d3f] text-[#f4f1e8] shadow-sm">
        <div className="grid grid-cols-1 items-center gap-6 p-6 sm:p-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#c8ded3]">
              <span className="font-mono uppercase tracking-[0.16em]">TODAY&apos;S ANCHOR</span>
              <span aria-hidden="true">/</span>
              <span>{parseDateKey(todayKey).getMonth() + 1}月{parseDateKey(todayKey).getDate()}日 · {WEEKDAY_FULL[now.getDay()]}</span>
              <span className="rounded-full border border-white/20 px-2 py-0.5 text-[11px]">{state.profile.grade}</span>
            </div>
            <h2 className="mt-3 text-2xl font-bold leading-tight tracking-tight sm:text-[2rem]">
              {getGreeting(now)}，{state.profile.studentName}。
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#d5e6de]">{state.profile.motto}</p>

            <div className="mt-6 rounded-2xl border border-white/15 bg-white/[0.06] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#c8ded3]">
                <span>建议先做这一件</span>
                {topTask ? <span className="font-mono">{topTask.estimatedPomodoros} 个番茄 · {topTask.subject}</span> : null}
              </div>
              <p className="mt-1.5 text-lg font-semibold leading-snug text-white sm:text-xl">
                {topTask ? topTask.title : "今日重点已清空，可以做一次轻松复盘"}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                {topTask ? (
                  <button type="button" className="btn btn-paper min-h-[44px] px-4" onClick={() => startFocusForTask(topTask)}>
                    <Timer size={17} weight="bold" /> 立即专注 25 分钟
                  </button>
                ) : (
                  <button type="button" className="btn btn-paper min-h-[44px] px-4" onClick={() => setEditingTask(null)}>
                    <Plus size={17} weight="bold" /> 安排下一个任务
                  </button>
                )}
                <button type="button" className="btn min-h-[44px] border border-white/30 bg-transparent text-[#f4f1e8] hover:bg-white/10" onClick={() => setView("focus")}>
                  打开专注计时器 <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-start gap-5 lg:col-span-4 lg:justify-center">
            <div className="text-[#a9d8c3]">
              <ProgressRing value={stats.goalPercent} size={168} stroke={11} label="今日专注目标完成度">
                <span className="font-mono text-4xl font-bold text-[#f4f1e8] tabular">{stats.focusMinutes}</span>
                <span className="mt-0.5 text-xs text-[#c8ded3]">/ {stats.focusGoal} 分钟</span>
                <span className="mt-1 font-mono text-[11px] text-[#a9d8c3] tabular">{stats.goalPercent}%</span>
              </ProgressRing>
            </div>
            <div className="space-y-2 text-xs text-[#c8ded3] lg:hidden">
              <p>已完成 <strong className="text-white">{stats.focusSessions}</strong> 段专注</p>
              <p>距离 {state.profile.examName} 还有 <strong className="font-mono text-white">{stats.examDays}</strong> 天</p>
            </div>
          </div>
        </div>
      </section>

      {/* Hairline KPI strip instead of generic cards */}
      <section className="panel grid grid-cols-2 overflow-hidden py-4 lg:grid-cols-4 lg:py-5" aria-label="今日关键数据">
        <div className="px-4 lg:px-6">
          <div className="flex items-center gap-2 text-xs text-ink-3"><Timer size={15} className="text-brand" /> 今日深度专注</div>
          <p className="mt-2 font-mono text-2xl font-bold tabular">{stats.focusMinutes}<span className="ml-1 text-sm font-normal text-ink-3">分钟</span></p>
          <p className="mt-1 text-xs text-ink-3">{stats.focusSessions} 个专注时段已记录</p>
        </div>
        <div className="border-l border-line px-4 lg:px-6">
          <div className="flex items-center gap-2 text-xs text-ink-3"><CheckCircle size={15} className="text-brand" /> 今日待办推进</div>
          <p className="mt-2 font-mono text-2xl font-bold tabular">{stats.todayCompleted}<span className="text-lg text-ink-3">/{stats.todayTaskCount}</span></p>
          <p className="mt-1 text-xs text-ink-3">完成率 {stats.taskPercent}%</p>
        </div>
        <button type="button" className="mt-4 px-4 text-left lg:mt-0 lg:border-l lg:border-line lg:px-6" onClick={() => dueMistakes[0] && setReviewingMistake(dueMistakes[0])}>
          <div className="flex items-center gap-2 text-xs text-ink-3"><BookOpen size={15} className="text-accent" /> 到期错题复习</div>
          <p className="mt-2 font-mono text-2xl font-bold text-accent tabular">{dueMistakes.length}<span className="ml-1 text-sm font-normal text-ink-3">题</span></p>
          <p className="mt-1 flex items-center gap-0.5 text-xs font-medium text-accent">点击开始主动回忆 <ArrowUpRight size={13} /></p>
        </button>
        <div className="mt-4 border-l border-line px-4 lg:mt-0 lg:px-6">
          <div className="flex items-center gap-2 text-xs text-ink-3"><Fire size={15} className="text-accent" /> 连续学习天数</div>
          <p className="mt-2 font-mono text-2xl font-bold tabular">{stats.streakDays}<span className="ml-1 text-sm font-normal text-ink-3">天</span></p>
          <p className="mt-1 text-xs text-ink-3">距{state.profile.examName} {stats.examDays} 天</p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-7">
          <section className="panel overflow-hidden" aria-labelledby="today-tasks-title">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div className="flex items-center gap-2.5">
                <h3 id="today-tasks-title" className="text-base font-bold tracking-tight">优先推进</h3>
                <span className="chip bg-brand-soft text-brand">{activeTasks.length} 项待完成</span>
              </div>
              <button type="button" className="btn btn-ghost min-h-[36px] text-xs" onClick={() => setView("tasks")}>
                全部任务 <ArrowRight size={14} />
              </button>
            </div>

            {activeTasks.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <CheckCircle size={32} className="mx-auto text-brand" weight="light" />
                <p className="mt-3 text-sm font-semibold">今天的任务全部完成了</p>
                <p className="mt-1 text-xs text-ink-3">可以预习明天的内容，或者给自己留半小时放空。</p>
              </div>
            ) : (
              <div className="hairline-divide px-5">
                {activeTasks.slice(0, 5).map((task) => <TaskRow key={task.id} task={task} compact />)}
              </div>
            )}

            <form onSubmit={addQuickTask} className="flex flex-col gap-2 border-t border-line bg-surface p-3.5 sm:flex-row">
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
                <button type="submit" className="btn btn-primary" disabled={!quickTitle.trim()}>
                  <Plus size={16} weight="bold" /> 添加
                </button>
              </div>
            </form>
          </section>

          <section className="panel p-5" aria-labelledby="reflection-title">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkle size={17} className="text-brand" />
                <h3 id="reflection-title" className="text-base font-bold">晚间三行复盘</h3>
              </div>
              <span className="text-xs text-ink-3">存在本地，自动纳入云端备份</span>
            </div>
            <ReflectionBox key={`${todayKey}-${existingReflection}`} date={todayKey} initial={existingReflection} />
          </section>
        </div>

        <div className="space-y-5 xl:col-span-5">
          <section className="panel overflow-hidden" aria-labelledby="today-schedule-title">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div className="flex items-center gap-2">
                <CalendarBlank size={17} className="text-brand" />
                <h3 id="today-schedule-title" className="text-base font-bold">今日课程节奏</h3>
              </div>
              <button type="button" className="btn btn-ghost min-h-[36px] text-xs" onClick={() => setView("schedule")}>课程表 <ArrowRight size={13} /></button>
            </div>
            {todayCourses.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-ink-3">今天没有排入课程，点击上方「课程表」自由安排。</p>
            ) : (
              <ol className="max-h-[320px] divide-y divide-line overflow-y-auto px-5">
                {todayCourses.slice(0, 8).map(({ course, period }) => {
                  const isCurrent = period?.id === activePeriod;
                  return (
                    <li key={course.id} className={`flex items-center justify-between py-2.5 text-sm ${isCurrent ? "-mx-2 rounded-lg bg-brand-soft px-2" : ""}`}>
                      <div className="flex items-center gap-3">
                        <span className="w-14 font-mono text-[11px] text-ink-3 tabular">{period?.time.slice(0, 5)}</span>
                        <span className="font-medium text-ink">{course.title}</span>
                      </div>
                      <span className={`text-[11px] ${isCurrent ? "font-semibold text-brand" : "text-ink-3"}`}>
                        {isCurrent ? "正在上课" : period?.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section className="panel overflow-hidden" aria-labelledby="due-review-title">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 id="due-review-title" className="text-base font-bold">错题记忆保鲜</h3>
              {dueMistakes.length > 0 ? <span className="chip bg-accent-soft text-accent">{dueMistakes.length} 题到期</span> : null}
            </div>
            {dueMistakes.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-ink-3">今天的到期错题已清零，记忆保持得很稳。</p>
            ) : (
              <>
                <ul className="divide-y divide-line px-5">
                  {dueMistakes.slice(0, 3).map((item) => (
                    <li key={item.id} className="py-3">
                      <div className="flex items-center justify-between gap-2">
                        <SubjectBadge subject={item.subject} size="xs" />
                        <span className="text-[11px] text-ink-3">第 {item.reviewCount + 1} 轮</span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-sm font-medium leading-snug">{item.title}</p>
                    </li>
                  ))}
                </ul>
                <div className="border-t border-line p-4">
                  <button type="button" className="btn btn-primary w-full" onClick={() => setReviewingMistake(dueMistakes[0] ?? null)}>
                    开始今日复习（{dueMistakes.length} 题）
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
    <form className="mt-3" onSubmit={(e) => {
      e.preventDefault();
      store.saveReflection(date, value);
      setSaved(true);
      window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: "今日复盘已保存" } }));
    }}>
      <label htmlFor={`reflection-${date}`} className="sr-only">今日复盘内容</label>
      <textarea
        id={`reflection-${date}`}
        className="input min-h-[88px] resize-y"
        value={value}
        maxLength={500}
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
        }}
        placeholder="今天哪道题真正搞懂了？明天第一步先做什么？"
      />
      <div className="mt-2 flex items-center justify-between">
        <span className="text-xs text-ink-3">{value.length}/500 · {saved ? "已保存" : "写完点保存或 Ctrl+Enter"}</span>
        <button type="submit" className="btn btn-outline min-h-[36px] px-3 text-xs">保存复盘</button>
      </div>
    </form>
  );
}
