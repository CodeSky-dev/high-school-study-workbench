"use client";

import { useState, type FormEvent } from "react";
import {
  Add,
  ArrowRight,
  Book,
  Calendar,
  Checkmark,
  Layers,
  CheckmarkFilled,
  Play,
  Timer,
  WarningAltFilled,
} from "@/components/icons";
import {
  PERIODS,
  SUBJECTS,
  WEEKDAY_FULL,
  formatDueLabel,
  formatLongDate,
  getDueMistakes,
  getTodayStats,
  sortTasks,
  toDateKey,
  type Subject,
} from "@study/core";
import { inferSubjectFromText } from "@/lib/quick-capture";
import { useStableTaskOrder } from "@/lib/use-stable-task-order";
import { notifyToast } from "@/lib/timer-store";
import { useStudy } from "./study-provider";
import { BookmarkSealArt, EmptyState, PageHeader, ProgressBar, SubjectBadge, Tag } from "./ui";
import { TaskRow } from "./task-row";

function currentPeriodId(now: Date): string | null {
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  for (const period of PERIODS) {
    const [start = "", end = ""] = period.time.split("–");
    if (hhmm >= start && hhmm <= end) return period.id;
  }
  return null;
}

export function TodayView() {
  const {
    state,
    store,
    now,
    setView,
    setEditingTask,
    setEditingMistake,
    setReviewingMistake,
    startFocusForTask,
    timerStore,
    toggleTask,
    openSettings,
    openDecompose,
  } = useStudy();
  const todayKey = toDateKey(now);
  const stats = getTodayStats(state, todayKey);
  const dueMistakes = getDueMistakes(state.mistakes, todayKey);
  const hasExamGoal = state.profile.examName !== "未设置";
  const activeTasks = sortTasks(
    state.tasks.filter((t) => !t.completed && (t.dueDate <= todayKey || t.priority === "high")),
    todayKey,
  );
  const upcomingTasks = sortTasks(
    state.tasks.filter((t) => !t.completed && t.dueDate > todayKey && t.priority !== "high"),
    todayKey,
  );

  // Keep tasks that were active when the view opened in place after checking them,
  // so the completion wash and strike-through are visible and reversible right there.
  const [sessionIds, setSessionIds] = useState<string[]>(() => activeTasks.map((task) => task.id));
  const priorityPool = sortTasks(
    state.tasks.filter((t) =>
      (!t.completed && (t.dueDate <= todayKey || t.priority === "high"))
      || (t.completed && sessionIds.includes(t.id)),
    ),
    todayKey,
  );
  const visiblePriorityTasks = useStableTaskOrder(priorityPool, "today-priority");
  const heldCompletedCount = visiblePriorityTasks.filter((task) => task.completed).length;

  const overdueCount = activeTasks.filter((t) => t.dueDate < todayKey).length;
  const topTask = activeTasks[0] ?? null;
  const topDue = topTask ? formatDueLabel(topTask.dueDate, todayKey) : null;
  const nextUpcoming = upcomingTasks[0] ?? null;
  const nextUpcomingDue = nextUpcoming ? formatDueLabel(nextUpcoming.dueDate, todayKey) : null;
  const isFreshWorkspace = state.tasks.length === 0;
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
  const [quickSubjectOverride, setQuickSubjectOverride] = useState<Subject | null>(null);
  const quickSubject = quickSubjectOverride ?? inferSubjectFromText(quickTitle) ?? primarySubject;
  const [starterTitle, setStarterTitle] = useState("");
  const [starterSubjectOverride, setStarterSubjectOverride] = useState<Subject | null>(null);
  const starterSubject = starterSubjectOverride ?? inferSubjectFromText(starterTitle) ?? "数学";

  const addQuickTask = (event: FormEvent) => {
    event.preventDefault();
    if (!quickTitle.trim()) return;
    const created = store.addTask({ title: quickTitle, subject: quickSubject, priority: "medium", kind: "homework", dueDate: todayKey, estimatedPomodoros: 2 });
    setQuickTitle("");
    setQuickSubjectOverride(null);
    notifyToast("今日任务已添加", {
      actionLabel: "撤销",
      onAction: () => store.deleteTask(created.id),
    });
  };

  const addStarterTask = (event: FormEvent) => {
    event.preventDefault();
    if (!starterTitle.trim()) return;
    const created = store.addTask({ title: starterTitle, subject: starterSubject, priority: "high", kind: "homework", dueDate: todayKey, estimatedPomodoros: 2 });
    setStarterTitle("");
    setStarterSubjectOverride(null);
    notifyToast("第一项任务已加入今日列表", {
      actionLabel: "撤销",
      onAction: () => store.deleteTask(created.id),
    });
  };

  const startFreeFocus = () => {
    timerStore.startFocus(null, topTask?.subject ?? "数学");
    setView("focus");
  };

  return (
    <div className="view-enter space-y-4">
      <PageHeader
        title="今日概览"
        meta={`${formatLongDate(todayKey)} · ${WEEKDAY_FULL[now.getDay()]} · ${state.profile.grade}`}
        actions={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setView("focus")}>
              <Timer size={16} aria-hidden="true" /> 专注计时
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setEditingTask(null)}>
              <Add size={16} aria-hidden="true" /> 新建任务 <kbd className="kbd kbd-on-brand ml-1 hidden sm:inline-flex" aria-hidden="true">N</kbd>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Primary next action — truthful to fresh, all-done and upcoming states */}
        <section className="panel flex flex-col p-4 sm:p-5 xl:col-span-8" aria-labelledby="next-task-title">
          {isFreshWorkspace ? (
            <>
              <p className="text-xs font-semibold text-brand-ink">起步第一步</p>
              <h2 id="next-task-title" className="mt-2 text-balance text-lg font-semibold leading-7 text-ink sm:text-xl sm:leading-8">
                先写下今天要做的一件事
              </h2>
              <p className="mt-2 text-sm leading-6 text-ink-2">
                一个具体的范围比一句“今天努力”更容易开始。添加后可直接进入专注计时，数据只保存在本机。
              </p>

              <form onSubmit={addStarterTask} className="mt-4">
                <label htmlFor="starter-task-input" className="sr-only">第一项任务名称</label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="starter-task-input"
                    className="input min-w-0 flex-1"
                    value={starterTitle}
                    onChange={(e) => setStarterTitle(e.target.value)}
                    placeholder="例如：完成导数专题第 1–8 题"
                    maxLength={120}
                  />
                  <label htmlFor="starter-task-subject" className="sr-only">任务科目</label>
                  <select
                    id="starter-task-subject"
                    className="input select sm:w-28 sm:shrink-0"
                    value={starterSubject}
                    onChange={(e) => setStarterSubjectOverride(e.target.value as Subject)}
                  >
                    {SUBJECTS.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                  <button type="submit" className="btn btn-primary shrink-0" disabled={!starterTitle.trim()}>
                    <Add size={16} aria-hidden="true" /> 添加任务
                  </button>
                </div>
              </form>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-outline" onClick={startFreeFocus}>
                    <Timer size={16} aria-hidden="true" /> 直接开始专注
                  </button>
                  <button type="button" className="btn btn-tertiary" onClick={() => openSettings("p-exam")}>
                    设置考试目标
                  </button>
                </div>
                <span className="hidden text-xs text-ink-3 sm:inline">支持输入关键词自动识别科目</span>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-brand-ink">
                  {topTask ? "下一项优先任务" : nextUpcoming ? "今日到期安排已处理" : "今日任务"}
                </p>
                {topTask && topDue ? (
                  topDue.overdue ? (
                    <Tag tone="critical">{topDue.label}</Tag>
                  ) : (
                    <span className="text-xs text-ink-2">截止：{topDue.label}</span>
                  )
                ) : nextUpcoming && nextUpcomingDue ? (
                  <Tag tone="info">后续 · {nextUpcomingDue.label}</Tag>
                ) : null}
              </div>

              {topTask ? (
                <>
                  <h2 id="next-task-title" className="mt-2 text-balance text-lg font-semibold leading-7 text-ink sm:text-xl sm:leading-8">
                    {topTask.title}
                  </h2>
                  {topTask.notes ? <p className="mt-2 line-clamp-2 text-sm leading-6 text-ink-2">{topTask.notes}</p> : null}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <SubjectBadge subject={topTask.subject} />
                    <Tag tone={topTask.priority === "high" ? "warning" : "neutral"}>{topTask.priority === "high" ? "高优先级" : topTask.priority === "medium" ? "中优先级" : "低优先级"}</Tag>
                    <span className="text-xs text-ink-2">预计 {topTask.estimatedPomodoros} 个番茄 · 已完成 {topTask.completedPomodoros} 个</span>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" className="btn btn-primary" onClick={() => startFocusForTask(topTask)}>
                      <Play size={16} aria-hidden="true" /> 开始专注
                    </button>
                    <button type="button" className="btn btn-outline" onClick={() => toggleTask(topTask)}>
                      <Checkmark size={16} aria-hidden="true" /> 标记完成
                    </button>
                    <button type="button" className="btn btn-tertiary" onClick={() => openDecompose(topTask.title)}>
                      <Layers size={16} aria-hidden="true" /> 拆解步骤
                    </button>
                    <button type="button" className="btn btn-tertiary" onClick={() => setView("tasks")}>
                      查看全部任务 <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  </div>
                </>
              ) : nextUpcoming ? (
                <>
                  <h2 id="next-task-title" className="mt-2 text-balance text-lg font-semibold leading-7 text-ink sm:text-xl sm:leading-8">
                    今天没有到期的优先任务
                  </h2>
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-[var(--p-color-bg-surface-secondary)] px-3 py-2.5">
                    <span className="text-xs text-ink-3">接下来：</span>
                    <SubjectBadge subject={nextUpcoming.subject} size="xs" />
                    <span className="min-w-0 flex-1 break-words text-sm font-medium text-ink">{nextUpcoming.title}</span>
                    <span className="text-xs text-ink-2">{nextUpcomingDue?.label} 截止</span>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" className="btn btn-primary" onClick={() => startFocusForTask(nextUpcoming)}>
                      <Play size={16} aria-hidden="true" /> 提前开始专注
                    </button>
                    <button type="button" className="btn btn-outline" onClick={() => setEditingTask(null)}>
                      <Add size={16} aria-hidden="true" /> 新建今日任务
                    </button>
                    <button type="button" className="btn btn-tertiary" onClick={() => setView("tasks")}>
                      查看后续任务 <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-1 flex-col justify-center">
                  <div className="flex items-start gap-3.5">
                    <BookmarkSealArt size={48} />
                    <div className="min-w-0">
                      <h2 id="next-task-title" className="text-lg font-semibold leading-7 text-ink">
                        手头的任务都已完成
                      </h2>
                      <p className="mt-1 text-sm leading-6 text-ink-2">
                        已累计标记完成 {state.tasks.filter((t) => t.completed).length} 项任务，今日专注 {stats.focusMinutes} 分钟。
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" className="btn btn-primary" onClick={() => setEditingTask(null)}>
                      <Add size={16} aria-hidden="true" /> 新建学习任务
                    </button>
                    <button type="button" className="btn btn-outline" onClick={startFreeFocus}>
                      <Timer size={16} aria-hidden="true" /> 开始自由专注
                    </button>
                  </div>
                </div>
              )}

              {overdueCount > 0 ? (
                <div className="inline-note inline-note-warning mt-4" role="status">
                  <WarningAltFilled size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <p>有 {overdueCount} 项任务已逾期。当前列表已按优先级和截止日期排序，建议先处理逾期项。</p>
                </div>
              ) : null}
            </>
          )}
        </section>

        {/* Progress & factual metrics */}
        <section className="panel p-4 sm:p-5 xl:col-span-4" aria-labelledby="goal-summary-title">
          <div className="flex items-center justify-between gap-2">
            <h2 id="goal-summary-title" className="text-[13px] font-medium text-ink-2">今日专注目标</h2>
            {stats.goalPercent >= 100 ? <Tag tone="success">已达成</Tag> : <Timer size={16} aria-hidden="true" className="text-ink-3" />}
          </div>
          <p className="mt-2 flex items-baseline gap-1.5">
            <span className="data-num text-3xl font-semibold text-ink">{stats.focusMinutes}</span>
            <span className="text-sm text-ink-2">/ {stats.focusGoal} 分钟</span>
          </p>
          <ProgressBar value={stats.goalPercent} label="今日专注目标完成度" className="mt-3" />
          <p className="mt-2 text-xs text-ink-3">
            已完成 {stats.focusSessions} 段专注 · 目标完成度{" "}
            <span className={`font-medium tabular ${stats.goalPercent >= 100 ? "text-success" : "text-brand-ink"}`}>{stats.goalPercent}%</span>
          </p>

          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-3">
            <div>
              <dt className="text-xs text-ink-2">今日任务</dt>
              <dd className="mt-0.5 text-base font-semibold text-ink tabular">{stats.todayCompleted} / {stats.todayTaskCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-2">到期错题</dt>
              <dd className="mt-0.5 text-base font-semibold tabular">
                {dueMistakes.length > 0 ? (
                  <button
                    type="button"
                    className="text-danger underline decoration-transparent underline-offset-4 hover:decoration-current"
                    onClick={() => dueMistakes[0] && setReviewingMistake(dueMistakes[0], "due")}
                    aria-label={`复习 ${dueMistakes.length} 道到期错题`}
                  >
                    {dueMistakes.length} 题
                  </button>
                ) : (
                  <span className="text-ink">0 题</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-2">连续学习</dt>
              <dd className="mt-0.5 text-base font-semibold text-ink tabular">{stats.streakDays} 天</dd>
            </div>
            <div>
              <dt className="truncate text-xs text-ink-2" title={hasExamGoal ? state.profile.examName : "尚未设置考试目标"}>
                {hasExamGoal ? state.profile.examName : "考试目标"}
              </dt>
              <dd className="mt-0.5 text-base font-semibold text-ink tabular">
                {hasExamGoal ? (
                  `${stats.examDays} 天`
                ) : (
                  <button type="button" className="btn btn-tertiary -ml-2 min-h-[28px] px-2 text-xs text-brand-ink" onClick={() => openSettings("p-exam")}>
                    设置日期
                  </button>
                )}
              </dd>
            </div>
          </dl>
          {state.examRecords.length > 0 ? (() => {
            const latest = [...state.examRecords].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt))[0]!;
            const total = latest.scores.reduce((sum, item) => sum + item.score, 0);
            return (
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5 text-xs">
                <span className="min-w-0 truncate text-ink-2" title={latest.name}>最近成绩：{latest.name}</span>
                <button
                  type="button"
                  className="shrink-0 font-medium text-ink underline decoration-transparent underline-offset-4 hover:decoration-current tabular"
                  onClick={() => setView("scores")}
                >
                  {Math.round(total * 10) / 10} 分 →
                </button>
              </div>
            );
          })() : null}
          {state.profile.motto ? (
            <p className="mt-3 border-t border-line pt-2.5 text-xs leading-5 text-ink-2">{state.profile.motto}</p>
          ) : null}
        </section>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          <section className="section-block" aria-labelledby="today-tasks-title">
            <div className="section-head">
              <div className="flex items-baseline gap-3">
                <h2 id="today-tasks-title" className="section-title">优先推进</h2>
                <span className="text-xs text-ink-2">{activeTasks.length} 项未完成</span>
              </div>
              <div className="flex items-center gap-1">
                {heldCompletedCount > 0 ? (
                  <button
                    type="button"
                    className="btn btn-tertiary px-2 text-xs"
                    onClick={() => setSessionIds(activeTasks.map((task) => task.id))}
                  >
                    收起已完成（{heldCompletedCount}）
                  </button>
                ) : null}
                <button type="button" className="btn btn-tertiary px-2 text-xs" onClick={() => setView("tasks")}>
                  全部任务 <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </div>

            {visiblePriorityTasks.length === 0 ? (
              <EmptyState
                icon={isFreshWorkspace ? <BookmarkSealArt size={44} complete={false} /> : <CheckmarkFilled size={22} />}
                title={isFreshWorkspace ? "任务列表还是空的" : "当前没有待推进的任务"}
                description={isFreshWorkspace ? "可以在上方写下第一件事，或使用下方快速添加。" : "可以添加新任务，或前往学习任务页面检查其他日期的安排。"}
                action={isFreshWorkspace ? undefined : <button type="button" className="btn btn-outline" onClick={() => setEditingTask(null)}>新建任务</button>}
              />
            ) : (
              <div className="hairline-divide">
                {visiblePriorityTasks.map((task) => <TaskRow key={task.id} task={task} compact />)}
              </div>
            )}

            <form onSubmit={addQuickTask} className="mt-4 border-t border-line pt-4">
              <label htmlFor="quick-task-input" className="label">快速添加今日任务</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="quick-task-input"
                  className="input min-w-0 flex-1"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="例如：完成导数专题 10 题"
                  maxLength={120}
                />
                <div className="flex gap-2">
                  <label htmlFor="quick-task-subject" className="sr-only">任务科目</label>
                  <select
                    id="quick-task-subject"
                    className="input select w-28 shrink-0"
                    value={quickSubject}
                    onChange={(e) => setQuickSubjectOverride(e.target.value as Subject)}
                  >
                    {SUBJECTS.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                  <button type="submit" className="btn btn-primary shrink-0" disabled={!quickTitle.trim()}>
                    <Add size={16} aria-hidden="true" /> 添加
                  </button>
                </div>
              </div>
            </form>
          </section>

          <section className="section-block" aria-labelledby="reflection-title">
            <div className="section-head">
              <h2 id="reflection-title" className="section-title">今日总结</h2>
              <span className="text-xs text-ink-3">最多 500 字</span>
            </div>
            <ReflectionBox key={todayKey} date={todayKey} initial={existingReflection} />
          </section>
        </div>

        <div className="space-y-4 xl:col-span-5">
          <section className="section-block" aria-labelledby="today-schedule-title">
            <div className="section-head">
              <h2 id="today-schedule-title" className="section-title">今日课程</h2>
              <button type="button" className="btn btn-tertiary px-2 text-xs" onClick={() => setView("schedule")}>
                课程表 <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
            {todayCourses.length === 0 ? (
              <EmptyState
                icon={<Calendar size={20} />}
                title="今天没有安排课程"
                action={<button type="button" className="btn btn-outline" onClick={() => setView("schedule")}>编辑课程表</button>}
              />
            ) : (
              <ol className="max-h-[340px] divide-y divide-line overflow-y-auto">
                {todayCourses.slice(0, 8).map(({ course, period }) => {
                  const isCurrent = period?.id === activePeriod;
                  return (
                    <li key={course.id} className={`flex items-center justify-between gap-3 py-2.5 text-sm ${isCurrent ? "rounded-md bg-[var(--p-color-bg-surface-emphasis)] px-2.5 text-ink" : "px-2.5"}`}>
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="shrink-0 font-mono text-xs text-ink-2 tabular">{period?.time.slice(0, 5)}</span>
                        <span className="truncate font-medium text-ink">{course.title}</span>
                      </div>
                      {isCurrent ? (
                        <Tag tone="emphasis">进行中</Tag>
                      ) : (
                        <span className="shrink-0 text-xs text-ink-3">{period?.label}</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section className="section-block" aria-labelledby="due-review-title">
            <div className="section-head">
              <h2 id="due-review-title" className="section-title">错题复习</h2>
              {state.mistakes.length === 0 ? (
                <Tag tone="neutral">未收录错题</Tag>
              ) : dueMistakes.length > 0 ? (
                <Tag tone="warning">{dueMistakes.length} 题待复习</Tag>
              ) : (
                <Tag tone="success">今日已完成</Tag>
              )}
            </div>
            {dueMistakes.length === 0 ? (
              state.mistakes.length === 0 ? (
                <EmptyState
                  icon={<Book size={20} />}
                  title="错题本还是空的"
                  description="收录一道做错的题，系统会按掌握程度安排后续复习。"
                  action={<button type="button" className="btn btn-outline" onClick={() => setEditingMistake(null)}>录入错题</button>}
                />
              ) : (
                <EmptyState
                  icon={<Book size={20} />}
                  title="今天没有到期的错题"
                  description="下次复习日期到达时会自动出现在这里。"
                  action={<button type="button" className="btn btn-outline" onClick={() => setView("mistakes")}>打开错题本</button>}
                />
              )
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {dueMistakes.slice(0, 3).map((item) => (
                    <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <SubjectBadge subject={item.subject} size="xs" />
                          <span className="text-xs text-ink-3">已复习 {item.reviewCount} 次</span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-sm font-medium leading-6 text-ink">{item.title}</p>
                      </div>
                      <button type="button" className="btn btn-outline shrink-0 px-3 text-xs" onClick={() => setReviewingMistake(item, "single")}>
                        复习
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="pt-3">
                  <button type="button" className="btn btn-primary w-full" onClick={() => dueMistakes[0] && setReviewingMistake(dueMistakes[0], "due")}>
                    开始复习（{dueMistakes.length} 题） <ArrowRight size={16} aria-hidden="true" />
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

  const save = () => {
    store.saveReflection(date, value);
    setSaved(true);
    notifyToast("今日总结已保存");
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label htmlFor={`reflection-${date}`} className="sr-only">今日总结内容</label>
      <textarea
        id={`reflection-${date}`}
        className="input min-h-[124px] resize-y"
        value={value}
        maxLength={500}
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            save();
          }
        }}
        placeholder="记录今天已掌握的内容、仍未解决的问题，以及明天首先要做的事。"
      />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs text-ink-3 tabular">
          <span>{value.length} / 500</span>
          {saved ? <Tag tone="success">已保存</Tag> : <span className="hidden sm:inline">Ctrl + Enter 保存</span>}
        </span>
        <button type="submit" className="btn btn-outline">保存总结</button>
      </div>
    </form>
  );
}
