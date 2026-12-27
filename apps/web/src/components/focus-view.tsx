"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { createPortal } from "react-dom";
import {
  Close,
  Minimize,
  Music,
  Pause,
  Play,
  Restart,
  SkipForward,
  Stop,
  Timer,
  Undo,
  VolumeUp,
  Maximize,
} from "@/components/icons";
import { POMODORO_PRESETS, SUBJECTS, formatTimer, toDateKey, type Subject } from "@study/core";
import { useStudy } from "./study-provider";
import { BookmarkSealArt, EmptyState, PageHeader, ProgressBar, SubjectBadge, Tag } from "./ui";

function primaryTimerLabel(timer: {
  running: boolean;
  phase: "focus" | "rest";
  remainingSeconds: number;
  durationSeconds: number;
}): string {
  if (timer.running) return "暂停计时";
  if (timer.phase === "rest") return "开始休息";
  return timer.remainingSeconds < timer.durationSeconds ? "继续计时" : "开始计时";
}

export function FocusTimerReadout({ size = "lg" }: { size?: "lg" | "hero" | "immersive" }) {
  const { timerStore } = useStudy();
  const timer = useSyncExternalStore(timerStore.subscribe, timerStore.getSnapshot, timerStore.getServerSnapshot);
  const sizeClass =
    size === "immersive"
      ? "text-[5rem] leading-none sm:text-[7rem] lg:text-[9rem]"
      : size === "hero"
        ? "text-[3.5rem] leading-none sm:text-[4.5rem] lg:text-[5rem]"
        : "text-6xl leading-none sm:text-7xl";
  return <span className={`data-num ${sizeClass}`}>{formatTimer(timer.remainingSeconds)}</span>;
}

export function MiniTimerIndicator() {
  const { timerStore, setView } = useStudy();
  const timer = useSyncExternalStore(timerStore.subscribe, timerStore.getSnapshot, timerStore.getServerSnapshot);
  if (!timer.running) return null;

  return (
    <button
      type="button"
      onClick={() => setView("focus")}
      className="shell-action shell-action-wide mini-timer-active font-mono text-xs text-[var(--p-color-shell-ink)]"
      title="返回专注计时"
      aria-label={`计时进行中，剩余 ${formatTimer(timer.remainingSeconds)}，返回专注计时`}
    >
      <Timer size={16} className="text-[var(--p-color-shell-accent)]" aria-hidden="true" />
      <span>{formatTimer(timer.remainingSeconds)}</span>
      <span className="hidden font-sans text-xs text-[var(--p-color-shell-muted)] 2xl:inline">{timer.phase === "focus" ? "专注中" : "休息中"}</span>
    </button>
  );
}

export function FocusView() {
  const {
    timerStore,
    state,
    noiseOn,
    noiseVolume,
    toggleNoise,
    setNoiseVolume,
    immersive,
    setImmersive,
    setEditingTask,
    now,
  } = useStudy();
  const timer = useSyncExternalStore(timerStore.subscribe, timerStore.getSnapshot, timerStore.getServerSnapshot);
  const [customMinutes, setCustomMinutes] = useState("30");
  const [customError, setCustomError] = useState("");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, button, a, [role='button'], [contenteditable='true']")) return;
      if (event.code === "Space" && !immersive) {
        event.preventDefault();
        timerStore.toggle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [timerStore, immersive]);

  useEffect(() => {
    document.title = timer.running
      ? `${formatTimer(timer.remainingSeconds)} · ${timer.phase === "focus" ? "专注中" : "休息中"} · 笃学`
      : "专注计时 · 笃学";
  }, [timer.remainingSeconds, timer.running, timer.phase]);

  const boundTask = state.tasks.find((t) => t.id === timer.taskId) ?? null;
  const openTasks = state.tasks.filter((t) => !t.completed);
  // The bound task may be completed or removed from the open list while the timer
  // still points at it; keep it in the options so the select does not show a value
  // that no longer exists.
  const taskOptions = boundTask && !openTasks.some((t) => t.id === boundTask.id) ? [boundTask, ...openTasks] : openTasks;
  const todayKey = toDateKey(now);
  const todaySessions = state.sessions
    .filter((s) => s.date === todayKey)
    .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));
  const todayMinutes = todaySessions.reduce((sum, s) => sum + s.minutes, 0);
  const progress = timer.durationSeconds > 0 ? ((timer.durationSeconds - timer.remainingSeconds) / timer.durationSeconds) * 100 : 0;
  const canFinishEarly = timer.phase === "focus" && timer.remainingSeconds < timer.durationSeconds;

  const applyCustomDuration = (event: FormEvent) => {
    event.preventDefault();
    const parsed = Number(customMinutes.trim());
    if (!customMinutes.trim() || !Number.isInteger(parsed) || parsed < 5 || parsed > 120) {
      setCustomError("请输入 5 到 120 之间的整数分钟数");
      return;
    }
    setCustomError("");
    timerStore.setCustomMinutes(parsed);
  };

  return (
    <div className="view-enter">
      <PageHeader
        title="专注计时"
        meta={`今日已完成 ${todaySessions.length} 段专注，共 ${todayMinutes} 分钟`}
        actions={
          <button type="button" className="btn btn-outline" onClick={() => setImmersive(true)}>
            <Maximize size={16} aria-hidden="true" /> 全屏专注
          </button>
        }
      />

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          <section className="panel" aria-label="专注计时器">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3 sm:px-5 sm:pt-4">
              <h2 className="text-base font-semibold text-ink">计时器</h2>
              <div className="flex items-center gap-2">
                <SubjectBadge subject={timer.subject} />
                {timer.phase === "rest" ? (
                  <Tag tone="caution">休息阶段</Tag>
                ) : timer.running ? (
                  <Tag tone="emphasis">计时中</Tag>
                ) : timer.remainingSeconds < timer.durationSeconds ? (
                  <Tag tone="neutral">已暂停</Tag>
                ) : (
                  <Tag tone="neutral">待开始</Tag>
                )}
              </div>
            </div>

            <div className="px-4 pt-3 sm:px-5">
              <div className="switcher" role="radiogroup" aria-label="专注时长预设">
                {POMODORO_PRESETS.map((preset) => {
                  const expectedDuration = timer.phase === "rest" ? preset.rest : preset.focus;
                  const active = timer.presetId === preset.id && timer.durationSeconds === expectedDuration;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      data-active={active}
                      className="switcher-btn flex-col !py-2"
                      onClick={() => timerStore.setPreset(preset.id)}
                    >
                      <span>{preset.label}</span>
                      <span className="text-xs font-normal opacity-80 tabular">
                        {Math.round(preset.focus / 60)} / {Math.round(preset.rest / 60)} 分钟
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="px-4 py-4 text-center sm:px-5 sm:py-5">
              <p className="text-sm font-medium text-ink-2">{timer.phase === "focus" ? "专注倒计时" : "休息倒计时"}</p>
              <div className="mt-3 text-ink" aria-live="off">
                <FocusTimerReadout size="hero" />
              </div>

              <div className="mx-auto mt-4 max-w-lg text-left">
                <div className="mb-2 flex items-center justify-between text-xs text-ink-2 tabular">
                  <span>已完成 {Math.min(100, Math.max(0, Math.round(progress)))}%</span>
                  <span>总时长 {Math.round(timer.durationSeconds / 60)} 分钟</span>
                </div>
                <ProgressBar value={progress} label="当前阶段完成进度" />
              </div>

              <div className="mx-auto mt-4 max-w-lg border-t border-line pt-4 text-sm text-ink-2">
                {boundTask ? (
                  <p className="line-clamp-2">
                    <span className="text-ink-3">关联任务：</span>
                    <span className="font-medium text-ink">{boundTask.title}</span>
                  </p>
                ) : (
                  <p>当前记录到「{timer.subject}」科目，未关联具体任务</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-b-[var(--p-border-radius-300)] border-t border-line bg-[var(--p-color-bg-surface-secondary)] px-4 py-3 sm:px-5">
              <button type="button" className="btn btn-primary min-h-[44px] px-5" onClick={() => timerStore.toggle()}>
                {timer.running ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
                {primaryTimerLabel(timer)}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => timerStore.reset()} aria-label="重置当前计时">
                <Restart size={16} aria-hidden="true" /> 重置
              </button>
              <button type="button" className="btn btn-outline" onClick={() => timerStore.skipPhase()}>
                <SkipForward size={16} aria-hidden="true" /> {timer.phase === "focus" ? "跳过专注去休息" : "结束休息"}
              </button>
              {canFinishEarly ? (
                <button type="button" className="btn btn-tertiary" onClick={() => timerStore.finishEarly()}>
                  <Stop size={16} aria-hidden="true" /> 结束并记录时长
                </button>
              ) : null}
              <span className="ml-auto hidden text-xs text-ink-3 lg:inline">快捷键：空格 开始 / 暂停</span>
            </div>
          </section>

          <FocusReceipt />

          <section className="section-block" aria-label="计时偏好">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">
              <div>
                <h3 className="text-sm font-semibold text-ink">背景雨声</h3>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button type="button" className="btn btn-outline" onClick={toggleNoise} aria-pressed={noiseOn}>
                    {noiseOn ? <VolumeUp size={16} aria-hidden="true" /> : <Music size={16} aria-hidden="true" />}
                    {noiseOn ? "关闭雨声" : "开启雨声"}
                  </button>
                  {noiseOn ? (
                    <label className="flex flex-1 items-center gap-2 text-xs text-ink-2">
                      <span>音量</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={noiseVolume}
                        onChange={(e) => setNoiseVolume(Number(e.target.value))}
                        className="min-w-0 flex-1"
                        aria-label="雨声音量"
                      />
                    </label>
                  ) : null}
                </div>
              </div>

              <form onSubmit={applyCustomDuration} noValidate>
                <label htmlFor="custom-focus-min" className="label">自定义专注时长（分钟）</label>
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    <input
                      id="custom-focus-min"
                      type="number"
                      min={5}
                      max={120}
                      step={1}
                      value={customMinutes}
                      aria-invalid={Boolean(customError)}
                      aria-describedby={customError ? "custom-focus-error" : undefined}
                      onChange={(e) => {
                        setCustomMinutes(e.target.value);
                        if (customError) setCustomError("");
                      }}
                      className={`input tabular ${customError ? "input-error" : ""}`}
                    />
                    {customError ? <p id="custom-focus-error" className="error-text">{customError}</p> : null}
                  </div>
                  <button type="submit" className="btn btn-outline shrink-0">应用</button>
                </div>
                {!customError ? <p className="field-hint">可设置 5–120 分钟</p> : null}
              </form>
            </div>
          </section>
        </div>

        <div className="space-y-4 xl:col-span-5">
          <section className="section-block" aria-labelledby="bind-target-title">
            <div className="section-head">
              <h2 id="bind-target-title" className="section-title">专注目标</h2>
              {timer.completedCount > 0 ? <Tag tone="emphasis">本次已完成 {timer.completedCount} 段</Tag> : null}
            </div>

            <label htmlFor="timer-task-select" className="label">关联任务</label>
            <select
              id="timer-task-select"
              className="input select"
              value={boundTask ? boundTask.id : ""}
              onChange={(e) => {
                const id = e.target.value || null;
                const task = state.tasks.find((t) => t.id === id);
                timerStore.bindTarget(id, task?.subject ?? timer.subject);
              }}
            >
              <option value="">不关联任务，仅记录科目</option>
              {taskOptions.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.subject} · {task.title}
                  {task.completed ? "（已完成）" : ""}
                </option>
              ))}
            </select>
            <p className="field-hint">关联任务完成专注后，会自动累计该任务的已完成番茄数。</p>

            <fieldset className="mt-4 border-0 p-0">
              <legend className="label">科目</legend>
              <div className="switcher-grid" role="group" aria-label="选择专注科目">
                {SUBJECTS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="switcher-btn"
                    data-active={timer.subject === item}
                    onClick={() => timerStore.bindTarget(timer.taskId, item as Subject)}
                    aria-pressed={timer.subject === item}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </fieldset>

            {boundTask ? (
              <div className="mt-4 border-t border-line pt-4">
                <p className="text-xs font-medium text-ink-3">当前任务</p>
                <p className="mt-1.5 text-base font-semibold leading-6 text-ink">{boundTask.title}</p>
                {boundTask.notes ? <p className="mt-1.5 text-sm leading-6 text-ink-2">{boundTask.notes}</p> : null}
                <button type="button" className="btn btn-tertiary -ml-3 mt-2 px-3 text-xs" onClick={() => setEditingTask(boundTask)}>
                  编辑任务详情
                </button>
              </div>
            ) : null}
          </section>

          <section className="section-block" aria-labelledby="today-sessions-title">
            <div className="section-head">
              <h2 id="today-sessions-title" className="section-title">今日专注记录</h2>
              <span className="text-xs text-ink-2 tabular">共 {todayMinutes} 分钟</span>
            </div>
            {todaySessions.length === 0 ? (
              <EmptyState title="今天还没有专注记录" description="完成至少 1 分钟专注后，记录会自动出现在这里。" />
            ) : (
              <ul className="divide-y divide-line">
                {todaySessions.map((session) => (
                  <li key={session.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div className="flex items-center gap-3">
                      <SubjectBadge subject={session.subject} size="xs" />
                      <span className="font-medium text-ink tabular">{session.minutes} 分钟</span>
                    </div>
                    <time className="font-mono text-xs text-ink-2 tabular" dateTime={session.completedAt}>
                      {new Date(session.completedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {immersive ? <ImmersiveOverlay /> : null}
    </div>
  );
}

function FocusReceipt() {
  const { lastFocusResult, dismissFocusResult, timerStore, state, toggleTask } = useStudy();
  const timer = useSyncExternalStore(timerStore.subscribe, timerStore.getSnapshot, timerStore.getServerSnapshot);
  if (!lastFocusResult) return null;

  const resultTask = lastFocusResult.taskId
    ? state.tasks.find((task) => task.id === lastFocusResult.taskId) ?? null
    : null;
  const todayKey = toDateKey(new Date());
  const todayMinutes = state.sessions
    .filter((session) => session.date === todayKey)
    .reduce((sum, session) => sum + session.minutes, 0);
  const restMinutes = Math.round(timer.durationSeconds / 60);
  const canMarkTaskComplete =
    resultTask !== null &&
    !resultTask.completed &&
    resultTask.completedPomodoros >= resultTask.estimatedPomodoros;

  return (
    <section className="focus-receipt p-4 sm:p-5" aria-label="上一段专注记录" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <BookmarkSealArt size={44} complete={resultTask?.completed ?? false} />
          <div>
            <p className="text-sm font-semibold text-ink">已记录 {lastFocusResult.minutes} 分钟专注</p>
            <p className="mt-0.5 text-xs text-ink-2">
              {lastFocusResult.subject} · 今日累计 {todayMinutes} / {state.profile.dailyFocusGoalMinutes} 分钟
            </p>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-tertiary btn-icon -mr-1 -mt-1"
          onClick={dismissFocusResult}
          aria-label="关闭专注记录提示"
          title="关闭提示"
        >
          <Close size={16} aria-hidden="true" />
        </button>
      </div>

      {resultTask && lastFocusResult.pomodorosBefore !== null && lastFocusResult.pomodorosAfter !== null ? (
        <p className="mt-3 text-xs leading-5 text-ink-2 tabular">
          任务番茄进度：{lastFocusResult.pomodorosBefore} → {lastFocusResult.pomodorosAfter} / {resultTask.estimatedPomodoros} 个
          {resultTask.completed ? "（任务已完成）" : ""}
        </p>
      ) : null}

      {lastFocusResult.goalReachedNow ? (
        <p className="mt-2 text-xs font-medium text-success">今日专注目标已达成，可以安排一段休息。</p>
      ) : null}

      {!timer.running ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {timer.phase === "rest" ? (
            <button type="button" className="btn btn-primary text-xs" onClick={() => timerStore.toggle()}>
              <Play size={15} aria-hidden="true" /> 开始 {restMinutes} 分钟休息
            </button>
          ) : null}
          <button
            type="button"
            className={timer.phase === "rest" ? "btn btn-outline text-xs" : "btn btn-primary text-xs"}
            onClick={() => timerStore.startFocus(lastFocusResult.taskId, lastFocusResult.subject)}
          >
            <Undo size={15} aria-hidden="true" /> 再专注一段
          </button>
          {canMarkTaskComplete && resultTask ? (
            <button type="button" className="btn btn-outline text-xs" onClick={() => toggleTask(resultTask)}>
              标记任务完成
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function ImmersiveOverlay() {
  const { timerStore, setImmersive, noiseOn, toggleNoise, state, lastFocusResult } = useStudy();
  const timer = useSyncExternalStore(timerStore.subscribe, timerStore.getSnapshot, timerStore.getServerSnapshot);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    containerRef.current?.querySelector<HTMLElement>("button")?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setImmersive(false);
        return;
      }
      if (e.key === "Tab" && containerRef.current) {
        const focusables = Array.from(containerRef.current.querySelectorAll<HTMLElement>("button:not([disabled])"));
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (first && last) {
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }
      const target = e.target as HTMLElement | null;
      if (e.code === "Space" && !target?.closest("button, a, input, textarea, select")) {
        e.preventDefault();
        timerStore.toggle();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      previousFocus?.focus();
    };
  }, [setImmersive, timerStore]);

  if (typeof document === "undefined") return null;

  const boundTask = state.tasks.find((task) => task.id === timer.taskId);
  const progress = timer.durationSeconds > 0 ? ((timer.durationSeconds - timer.remainingSeconds) / timer.durationSeconds) * 100 : 0;

  return createPortal(
    <div
      ref={containerRef}
      data-theme="dark"
      className="fixed inset-0 z-[90] flex flex-col bg-bg text-ink"
      role="dialog"
      aria-modal="true"
      aria-label="全屏专注计时"
    >
      <div className="flex min-h-16 items-center justify-between border-b border-line px-4 sm:px-6">
        <div className="flex items-center gap-3 text-sm">
          <span className="font-medium">笃学专注计时</span>
          <span className="tag tag-neutral">{timer.subject}</span>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setImmersive(false)}
        >
          <Minimize size={16} aria-hidden="true" /> 退出全屏 <kbd className="kbd">ESC</kbd>
        </button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        <p className="text-sm font-medium text-brand-ink">
          {timer.phase === "rest" ? "休息时间" : timer.running ? "专注进行中" : "计时已暂停"}
        </p>
        <div className="mt-4 text-ink">
          <FocusTimerReadout size="immersive" />
        </div>

        <div className="mt-10 w-full max-w-xl">
          <div className="progress-track">
            <div className="progress-fill" style={{ transform: `scaleX(${Math.min(100, Math.max(0, progress)) / 100})` }} />
          </div>
        </div>

        {lastFocusResult && timer.phase === "rest" ? (
          <p className="mt-3 text-xs text-ink-2">上一段已记录 {lastFocusResult.minutes} 分钟专注</p>
        ) : null}
        {boundTask ? <p className="mt-4 max-w-xl text-pretty text-base text-ink-2 sm:text-lg">{boundTask.title}</p> : null}

        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <button type="button" className="btn btn-primary min-h-[48px] px-8 text-base" onClick={() => timerStore.toggle()}>
            {timer.running ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
            {primaryTimerLabel(timer)}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={toggleNoise}
            aria-pressed={noiseOn}
          >
            <Music size={18} aria-hidden="true" /> {noiseOn ? "关闭雨声" : "开启雨声"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-line px-6 py-4 text-xs text-ink-2 sm:justify-between">
        <span>空格 开始或暂停 · ESC 退出全屏</span>
        <span>切换页面后计时仍会继续</span>
      </div>
    </div>,
    document.body,
  );
}
