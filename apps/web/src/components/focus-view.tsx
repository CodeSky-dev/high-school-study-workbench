"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  ArrowCounterClockwise,
  Check,
  Coffee,
  CornersIn,
  CornersOut,
  MusicNotes,
  Pause,
  Play,
  SkipForward,
  Stop,
} from "@phosphor-icons/react";
import { POMODORO_PRESETS, SUBJECTS, formatTimer, toDateKey, type Subject } from "@study/core";
import { useStudy } from "./study-provider";
import { TickMarks } from "./ui";

export function FocusTimerReadout({ size = "lg" }: { size?: "lg" | "hero" | "immersive" }) {
  const { timerStore } = useStudy();
  const timer = useSyncExternalStore(timerStore.subscribe, timerStore.getSnapshot, timerStore.getServerSnapshot);
  const sizeClass =
    size === "immersive"
      ? "text-[clamp(5rem,19vw,13rem)] leading-none"
      : size === "hero"
        ? "text-[clamp(3.9rem,11vw,6.5rem)] leading-none"
        : "text-6xl sm:text-7xl leading-none";
  return <span className={`serif-num ${sizeClass}`}>{formatTimer(timer.remainingSeconds)}</span>;
}

function MeridianDial({ progress, size = 380 }: { progress: number; size?: number }) {
  const radius = 162;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.min(100, Math.max(0, progress)) / 100);
  return (
    <svg
      viewBox="0 0 400 400"
      width={size}
      height={size}
      className="h-[300px] w-[300px] sm:h-[380px] sm:w-[380px]"
      aria-hidden="true"
    >
      <line x1="200" y1="16" x2="200" y2="384" stroke="var(--plate-line)" strokeWidth="0.8" strokeDasharray="2 6" />
      <line x1="16" y1="200" x2="384" y2="200" stroke="var(--plate-line)" strokeWidth="0.8" strokeDasharray="2 6" />
      <g className="orbit-spin">
        <circle cx="200" cy="200" r="188" fill="none" stroke="var(--plate-muted)" strokeOpacity="0.3" strokeWidth="1" strokeDasharray="3 7" />
        <TickMarks cx={200} cy={200} radius={180} count={120} majorEvery={10} majorLength={11} minorLength={5} color="var(--plate-muted)" opacity={0.65} />
        <rect x="196" y="6" width="8" height="8" fill="var(--plate-accent)" />
      </g>
      <g className="orbit-spin-fast">
        <circle cx="200" cy="200" r="132" fill="none" stroke="var(--plate-muted)" strokeOpacity="0.28" strokeWidth="1" strokeDasharray="1 5" />
        <circle cx="200" cy="68" r="3" fill="var(--plate-amber)" />
      </g>
      <circle cx="200" cy="200" r={radius} fill="none" stroke="rgba(185,199,236,0.15)" strokeWidth="4" />
      <circle
        cx="200"
        cy="200"
        r={radius}
        fill="none"
        stroke="var(--plate-accent)"
        strokeWidth="4"
        strokeLinecap="butt"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 200 200)"
        style={{ transition: "stroke-dashoffset 450ms linear" }}
      />
    </svg>
  );
}

export function MiniTimerPill() {
  const { timerStore, setView } = useStudy();
  const timer = useSyncExternalStore(timerStore.subscribe, timerStore.getSnapshot, timerStore.getServerSnapshot);
  if (!timer.running) return null;
  return (
    <button
      type="button"
      onClick={() => setView("focus")}
      className="chip hidden border border-brand/35 bg-brand-soft text-brand md:inline-flex"
      title="回到专注计时器"
    >
      <span className="h-1.5 w-1.5 animate-pulse bg-brand" />
      <span className="font-mono tabular">{formatTimer(timer.remainingSeconds)}</span>
      <span>{timer.phase === "focus" ? "专注中" : "休息中"}</span>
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
  } = useStudy();
  const timer = useSyncExternalStore(timerStore.subscribe, timerStore.getSnapshot, timerStore.getServerSnapshot);
  const [customMinutes, setCustomMinutes] = useState(30);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.key === "Escape" && immersive) {
        setImmersive(false);
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        timerStore.toggle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [timerStore, immersive, setImmersive]);

  useEffect(() => {
    document.title = timer.running
      ? `${formatTimer(timer.remainingSeconds)} · ${timer.phase === "focus" ? "专注中" : "休息中"} · 笃学 Desk`
      : "专注计时 · 笃学 Desk";
    return () => {
      document.title = "笃学 Desk · 高中生学习工作台";
    };
  }, [timer.remainingSeconds, timer.running, timer.phase]);

  const boundTask = state.tasks.find((t) => t.id === timer.taskId) ?? null;
  const openTasks = state.tasks.filter((t) => !t.completed);
  const todayKey = toDateKey(new Date());
  const todaySessions = state.sessions
    .filter((s) => s.date === todayKey)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  const progress = timer.durationSeconds > 0 ? ((timer.durationSeconds - timer.remainingSeconds) / timer.durationSeconds) * 100 : 0;

  return (
    <div className="space-y-7 view-enter">
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <section className="lg:col-span-7" aria-label="番茄专注计时器">
          <div className="hero-plate px-5 pb-7 pt-5 text-center sm:px-8 sm:pb-9" data-running={timer.running}>
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--plate-line)] pb-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--plate-muted)]">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 bg-[var(--plate-accent)]" aria-hidden="true" />
                MERIDIAN DIAL · 子午线观测窗
              </span>
              <span className="tabular">PROGRESS {String(Math.round(progress)).padStart(3, "0")}%</span>
            </div>

            <div className="relative z-10 mt-5 flex flex-wrap items-center justify-center gap-2" role="radiogroup" aria-label="专注时长预设">
              {POMODORO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={timer.presetId === preset.id}
                  className={`btn !rounded-full text-xs ${timer.presetId === preset.id ? "btn-paper" : "btn-plate"}`}
                  onClick={() => timerStore.setPreset(preset.id)}
                >
                  {preset.label} · {Math.round(preset.focus / 60)}/{Math.round(preset.rest / 60)}
                </button>
              ))}
            </div>

            <div className="relative z-10 mt-5 flex flex-col items-center">
              <div className="relative flex items-center justify-center">
                <MeridianDial progress={progress} />
                <div className="absolute inset-0 flex flex-col items-center justify-center px-8">
                  <span className={`chip border ${timer.phase === "rest" ? "border-transparent bg-[var(--plate-amber)] text-[#101a33]" : "border-[var(--plate-line)] bg-[#101b38]/70 text-[var(--plate-ink)]"}`}>
                    {timer.phase === "focus" ? (timer.running ? "正在深度专注" : "准备开始专注") : <><Coffee size={13} /> 休息放松眼睛</>}
                  </span>
                  <div className="mt-3 text-[var(--plate-ink)]">
                    <FocusTimerReadout size="hero" />
                  </div>
                  <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--plate-muted)]">
                    {timer.subject} · {timer.phase === "focus" ? "FOCUS" : "REST"}
                  </p>
                </div>
              </div>

              <p className="mt-4 max-w-md truncate text-sm text-[var(--plate-muted)]">
                {boundTask ? boundTask.title : `${timer.subject} · 自由专注（可在右侧绑定具体任务）`}
              </p>

              <div className="mt-4 h-1.5 w-64 max-w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                <div className="h-full rounded-full bg-[var(--plate-accent)] transition-[width] duration-300" style={{ width: `${Math.min(100, progress)}%` }} />
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <button type="button" className="btn btn-paper min-h-[50px] min-w-[136px] text-base" onClick={() => timerStore.toggle()}>
                  {timer.running ? <Pause size={20} weight="fill" /> : <Play size={20} weight="fill" />}
                  {timer.running ? "暂停一下" : timer.remainingSeconds < timer.durationSeconds ? "继续专注" : "开始专注"}
                </button>
                <button type="button" className="btn btn-plate min-h-[50px]" onClick={() => timerStore.reset()} aria-label="重置当前计时">
                  <ArrowCounterClockwise size={18} /> 重置
                </button>
                <button type="button" className="btn btn-plate min-h-[50px]" onClick={() => timerStore.skipPhase()} title="切换到下一阶段">
                  <SkipForward size={18} /> {timer.phase === "focus" ? "去休息" : "回专注"}
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[var(--plate-muted)]">
                {timer.phase === "focus" && timer.running ? (
                  <button type="button" className="inline-flex min-h-[36px] items-center gap-1 underline decoration-[var(--plate-line)] underline-offset-4 hover:text-white" onClick={() => timerStore.finishEarly()}>
                    <Stop size={13} /> 提前结束并记录已专注时长
                  </button>
                ) : null}
                <button type="button" className="inline-flex min-h-[36px] items-center gap-1 underline decoration-[var(--plate-line)] underline-offset-4 hover:text-white" onClick={() => setImmersive(true)}>
                  <CornersOut size={14} /> 全屏沉浸（空格暂停 / ESC 退出）
                </button>
              </div>
            </div>
          </div>

          {/* Ambient sound + custom duration — open instrument strip */}
          <div className="editorial-block mt-6 flex flex-col justify-between gap-4 !py-4 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={`btn ${noiseOn ? "btn-primary" : "btn-outline"}`} onClick={toggleNoise} aria-pressed={noiseOn}>
                <MusicNotes size={17} /> {noiseOn ? "雨声背景已开" : "开启雨声白噪音"}
              </button>
              {noiseOn ? (
                <div className="flex items-center gap-3">
                  <span className="flex h-4 items-end gap-[2px]" aria-hidden="true">
                    {[0, 1, 2, 3].map((bar) => (
                      <span key={bar} className="eq-bar h-4 w-[2px] bg-brand" style={{ animationDelay: `${bar * 140}ms` }} />
                    ))}
                  </span>
                  <label className="flex items-center gap-2 text-xs text-ink-3">
                    <span className="sr-only">白噪音音量</span>
                    <input type="range" min={0} max={1} step={0.05} value={noiseVolume} onChange={(e) => setNoiseVolume(Number(e.target.value))} className="w-24" />
                  </label>
                </div>
              ) : (
                <span className="text-xs text-ink-3">本地 Web Audio 合成，无需联网</span>
              )}
            </div>
            <form className="flex items-center gap-2" onSubmit={(e) => {
              e.preventDefault();
              timerStore.setCustomMinutes(customMinutes);
            }}>
              <label htmlFor="custom-focus-min" className="shrink-0 whitespace-nowrap text-xs text-ink-3">自定义分钟</label>
              <input id="custom-focus-min" type="number" min={5} max={120} value={customMinutes} onChange={(e) => setCustomMinutes(Number(e.target.value))} className="input tabular !w-20 text-center" />
              <button type="submit" className="btn btn-outline text-xs">设定</button>
            </form>
          </div>
        </section>

        <div className="space-y-7 lg:col-span-5">
          <section className="editorial-block" aria-labelledby="bind-target-title">
            <div className="editorial-block-head">
              <h3 id="bind-target-title" className="font-display text-2xl font-semibold text-ink">绑定当前专注目标</h3>
              {timer.completedCount > 0 ? <span className="chip bg-brand-soft text-brand">本次已 {timer.completedCount} 段</span> : null}
            </div>

            <div className="pt-4">
              <label htmlFor="timer-task-select" className="label">关联任务（完成后自动累积番茄数）</label>
              <select
                id="timer-task-select"
                className="input select"
                value={timer.taskId ?? ""}
                onChange={(e) => {
                  const id = e.target.value || null;
                  const task = state.tasks.find((t) => t.id === id);
                  timerStore.bindTarget(id, task?.subject ?? timer.subject);
                }}
              >
                <option value="">不绑定任务 · 仅记录科目</option>
                {openTasks.map((task) => <option key={task.id} value={task.id}>{task.subject}｜{task.title}</option>)}
              </select>

              <span className="label mt-5">当前科目 · SUBJECT INDEX</span>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-5">
                {SUBJECTS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`btn px-2 text-xs ${timer.subject === item ? "btn-primary" : "btn-outline"}`}
                    onClick={() => timerStore.bindTarget(timer.taskId, item as Subject)}
                    aria-pressed={timer.subject === item}
                  >
                    {item}
                  </button>
                ))}
              </div>

              {boundTask ? (
                <div className="mt-5 rounded-2xl border border-brand/15 bg-brand-soft/60 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-display text-lg font-semibold leading-snug text-ink">{boundTask.title}</p>
                    <Check size={17} className="mt-0.5 shrink-0 text-brand" />
                  </div>
                  {boundTask.notes ? <p className="mt-1.5 text-xs leading-relaxed text-ink-2">{boundTask.notes}</p> : null}
                  <button type="button" className="btn btn-ghost mt-2 min-h-[36px] px-0 text-xs text-brand hover:bg-transparent" onClick={() => setEditingTask(boundTask)}>查看 / 编辑任务详情 →</button>
                </div>
              ) : null}
            </div>
          </section>

          <section className="editorial-block" aria-labelledby="today-sessions-title">
            <div className="editorial-block-head">
              <h3 id="today-sessions-title" className="font-display text-2xl font-semibold text-ink">今日专注记录</h3>
              <span className="font-mono text-xs text-ink-3 tabular">Σ {todaySessions.reduce((sum, s) => sum + s.minutes, 0)} MIN</span>
            </div>
            {todaySessions.length === 0 ? (
              <p className="py-8 text-sm leading-relaxed text-ink-3">还没有完成专注段。点击「开始专注」，完成后这里会记下第一笔观测数据。</p>
            ) : (
              <ul className="hairline-divide max-h-[260px] overflow-y-auto">
                {todaySessions.map((session, index) => (
                  <li key={session.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                    <span className="flex items-center gap-3 font-medium text-ink">
                      <span className="font-mono text-[10px] text-ink-3">{String(index + 1).padStart(2, "0")}</span>
                      {session.subject} · {session.minutes} 分钟
                    </span>
                    <time className="font-mono text-ink-3 tabular">{new Date(session.completedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}</time>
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

function ImmersiveOverlay() {
  const { timerStore, setImmersive, noiseOn, toggleNoise } = useStudy();
  const timer = useSyncExternalStore(timerStore.subscribe, timerStore.getSnapshot, timerStore.getServerSnapshot);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setImmersive(false);
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [setImmersive]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-hidden bg-[#070e20] px-6 text-center text-[var(--plate-ink)]"
      role="dialog"
      aria-modal="true"
      aria-label="全屏沉浸专注"
      data-running={timer.running}
    >
      <div className="meridian-grid pointer-events-none absolute inset-0 opacity-[0.06]" aria-hidden="true" />
      <svg
        viewBox="0 0 800 800"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[min(94vw,760px)] w-[min(94vw,760px)] -translate-x-1/2 -translate-y-1/2 text-[var(--plate-muted)] opacity-25"
        aria-hidden="true"
      >
        <g className="orbit-spin">
          <circle cx="400" cy="400" r="370" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="4 10" />
          <TickMarks cx={400} cy={400} radius={360} count={180} majorEvery={15} majorLength={18} minorLength={7} />
          <ellipse cx="400" cy="400" rx="360" ry="140" fill="none" stroke="currentColor" strokeWidth="1" transform="rotate(-22 400 400)" />
        </g>
        <g className="orbit-spin-fast">
          <circle cx="400" cy="400" r="310" fill="none" stroke="var(--plate-accent)" strokeOpacity="0.6" strokeWidth="1" strokeDasharray="2 12" />
        </g>
      </svg>

      <div className="pointer-events-none absolute left-6 top-6 hidden font-mono text-[10px] uppercase tracking-[0.24em] text-[var(--plate-muted)] sm:block">
        POSITION · 深度观测 / {timer.subject}
      </div>
      <button type="button" className="btn btn-plate absolute right-5 top-5 z-20 sm:right-8 sm:top-8" onClick={() => setImmersive(false)}>
        <CornersIn size={16} /> 退出沉浸 <kbd className="border border-[var(--plate-line)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--plate-muted)]">ESC</kbd>
      </button>

      <div className="relative z-10 flex flex-col items-center">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-[var(--plate-amber)]">{timer.phase === "focus" ? "DEEP WORK · 勿扰观测中" : "TAKE A BREATH · 休息校准"}</p>
        <p className="mt-6 font-display text-2xl text-[var(--plate-muted)]">{timer.subject}</p>
        <div className="mt-4">
          <FocusTimerReadout size="immersive" />
        </div>
        <p className="mt-8 max-w-md font-display text-xl text-[var(--plate-muted)] sm:text-2xl">一次只做眼前这一件事。其余的，25 分钟以后再说。</p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <button type="button" className="btn btn-paper min-h-[50px] px-8 text-base" onClick={() => timerStore.toggle()}>
            {timer.running ? <Pause size={19} weight="fill" /> : <Play size={19} weight="fill" />}
            {timer.running ? "暂停" : "开始"}
          </button>
          <button type="button" className="btn btn-plate min-h-[50px]" onClick={toggleNoise} aria-pressed={noiseOn}>
            <MusicNotes size={17} /> {noiseOn ? "关闭雨声" : "雨声白噪音"}
          </button>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-6 left-6 right-6 hidden items-center justify-between font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--plate-muted)] sm:flex">
        <span>DAXUE MERIDIAN ALMANAC</span>
        <span>{timer.running ? "STATUS · RUNNING" : "STATUS · STANDBY"}</span>
      </div>
    </div>,
    document.body,
  );
}
