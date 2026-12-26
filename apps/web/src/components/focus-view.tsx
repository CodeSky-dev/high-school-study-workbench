"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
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

export function FocusTimerReadout({ size = "lg" }: { size?: "lg" | "hero" }) {
  const { timerStore } = useStudy();
  const timer = useSyncExternalStore(timerStore.subscribe, timerStore.getSnapshot, timerStore.getServerSnapshot);
  return (
    <span className={`font-mono font-bold tracking-tight tabular ${size === "hero" ? "text-[clamp(4.5rem,15vw,9.5rem)] leading-none" : "text-6xl sm:text-7xl"}`}>
      {formatTimer(timer.remainingSeconds)}
    </span>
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
      className="chip hidden border border-brand/25 bg-brand-soft text-brand md:inline-flex"
      title="回到专注计时器"
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand" />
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
    <div className="space-y-5 view-enter">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="lg:col-span-7" aria-label="番茄专注计时器">
          <div className="paper-grid relative overflow-hidden rounded-[24px] bg-[#1f4d3f] px-5 py-7 text-center text-[#f4f1e8] sm:px-8 sm:py-9">
            <div className="flex flex-wrap items-center justify-center gap-2" role="radiogroup" aria-label="专注时长预设">
              {POMODORO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={timer.presetId === preset.id}
                  className={`btn text-xs ${timer.presetId === preset.id ? "btn-paper" : "border border-white/25 bg-transparent text-[#f4f1e8] hover:bg-white/10"}`}
                  onClick={() => timerStore.setPreset(preset.id)}
                >
                  {preset.label} · {Math.round(preset.focus / 60)}/{Math.round(preset.rest / 60)}
                </button>
              ))}
            </div>

            <div className="mt-7 flex flex-col items-center">
              <span className={`chip ${timer.phase === "rest" ? "bg-[#e6c98c] text-[#2c2414]" : "bg-white/15 text-[#f4f1e8]"}`}>
                {timer.phase === "focus" ? (timer.running ? "正在深度专注" : "准备开始专注") : <><Coffee size={13} /> 休息放松眼睛</>}
              </span>
              <div className="mt-3">
                <FocusTimerReadout size="hero" />
              </div>
              <p className="mt-2 max-w-md truncate text-sm text-[#c8ded3]">
                {boundTask ? boundTask.title : `${timer.subject} · 自由专注（可在右侧绑定具体任务）`}
              </p>

              {/* Progress hairline */}
              <div className="mt-5 h-1 w-64 max-w-full overflow-hidden rounded-full bg-white/15" aria-hidden="true">
                <div className="h-full rounded-full bg-[#f4f1e8] transition-[width] duration-300" style={{ width: `${Math.min(100, progress)}%` }} />
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
                <button type="button" className="btn btn-paper min-h-[50px] min-w-[136px] text-base" onClick={() => timerStore.toggle()}>
                  {timer.running ? <Pause size={20} weight="fill" /> : <Play size={20} weight="fill" />}
                  {timer.running ? "暂停一下" : timer.remainingSeconds < timer.durationSeconds ? "继续专注" : "开始专注"}
                </button>
                <button type="button" className="btn min-h-[50px] border border-white/25 bg-transparent text-[#f4f1e8] hover:bg-white/10" onClick={() => timerStore.reset()} aria-label="重置当前计时">
                  <ArrowCounterClockwise size={18} /> 重置
                </button>
                <button type="button" className="btn min-h-[50px] border border-white/25 bg-transparent text-[#f4f1e8] hover:bg-white/10" onClick={() => timerStore.skipPhase()} title="切换到下一阶段">
                  <SkipForward size={18} /> {timer.phase === "focus" ? "去休息" : "回专注"}
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-[#c8ded3]">
                {timer.phase === "focus" && timer.running ? (
                  <button type="button" className="inline-flex items-center gap-1 underline-offset-4 hover:underline" onClick={() => timerStore.finishEarly()}>
                    <Stop size={13} /> 提前结束并记录已专注时长
                  </button>
                ) : null}
                <button type="button" className="inline-flex items-center gap-1 underline-offset-4 hover:underline" onClick={() => setImmersive(true)}>
                  <CornersOut size={14} /> 进入全屏沉浸（按空格暂停 / ESC 退出）
                </button>
              </div>
            </div>
          </div>

          {/* Ambient sound + custom duration */}
          <div className="panel mt-4 flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:px-5">
            <div className="flex items-center gap-3">
              <button type="button" className={`btn ${noiseOn ? "btn-primary" : "btn-outline"}`} onClick={toggleNoise} aria-pressed={noiseOn}>
                <MusicNotes size={17} /> {noiseOn ? "雨声背景已开" : "开启雨声白噪音"}
              </button>
              {noiseOn ? (
                <label className="flex items-center gap-2 text-xs text-ink-3">
                  <span className="sr-only">白噪音音量</span>
                  <input type="range" min={0} max={1} step={0.05} value={noiseVolume} onChange={(e) => setNoiseVolume(Number(e.target.value))} className="w-24 accent-[#1f4d3f]" />
                </label>
              ) : (
                <span className="text-xs text-ink-3">本地 Web Audio 合成，无需联网</span>
              )}
            </div>
            <form className="flex items-center gap-2" onSubmit={(e) => {
              e.preventDefault();
              timerStore.setCustomMinutes(customMinutes);
            }}>
              <label htmlFor="custom-focus-min" className="text-xs text-ink-3">自定义分钟</label>
              <input id="custom-focus-min" type="number" min={5} max={120} value={customMinutes} onChange={(e) => setCustomMinutes(Number(e.target.value))} className="input tabular !w-20 !py-1.5 text-center" />
              <button type="submit" className="btn btn-outline text-xs">设定</button>
            </form>
          </div>
        </section>

        <div className="space-y-4 lg:col-span-5">
          <section className="panel p-5" aria-labelledby="bind-target-title">
            <div className="flex items-center justify-between">
              <h3 id="bind-target-title" className="text-base font-bold">绑定当前专注目标</h3>
              {timer.completedCount > 0 ? <span className="chip bg-brand-soft text-brand">本次已 {timer.completedCount} 段</span> : null}
            </div>

            <label htmlFor="timer-task-select" className="label mt-4">关联任务（完成后自动累积番茄数）</label>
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

            <span className="label mt-4">当前科目</span>
            <div className="flex flex-wrap gap-1.5">
              {SUBJECTS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`btn min-h-[34px] px-2.5 text-xs ${timer.subject === item ? "btn-primary" : "btn-outline"}`}
                  onClick={() => timerStore.bindTarget(timer.taskId, item as Subject)}
                  aria-pressed={timer.subject === item}
                >
                  {item}
                </button>
              ))}
            </div>

            {boundTask ? (
              <div className="mt-4 rounded-xl bg-brand-soft p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">{boundTask.title}</p>
                  <Check size={17} className="shrink-0 text-brand" />
                </div>
                {boundTask.notes ? <p className="mt-1 text-xs leading-relaxed text-ink-2">{boundTask.notes}</p> : null}
                <button type="button" className="btn btn-ghost mt-2 min-h-[32px] px-0 text-xs text-brand" onClick={() => setEditingTask(boundTask)}>查看/编辑任务详情</button>
              </div>
            ) : null}
          </section>

          <section className="panel overflow-hidden" aria-labelledby="today-sessions-title">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h3 id="today-sessions-title" className="text-sm font-bold">今日专注记录</h3>
              <span className="font-mono text-xs text-ink-3 tabular">{todaySessions.reduce((sum, s) => sum + s.minutes, 0)} 分钟</span>
            </div>
            {todaySessions.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-ink-3">还没有完成专注段。点击「开始专注」，25 分钟后这里会出现第一笔记录。</p>
            ) : (
              <ul className="max-h-[260px] divide-y divide-line overflow-y-auto px-5">
                {todaySessions.map((session) => (
                  <li key={session.id} className="flex items-center justify-between py-2.5 text-xs">
                    <span className="font-medium text-ink">{session.subject} · {session.minutes} 分钟</span>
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

  return (
    <div className="paper-grid fixed inset-0 z-[80] flex flex-col items-center justify-center bg-[#142e25] px-6 text-center text-[#f4f1e8]" role="dialog" aria-modal="true" aria-label="全屏沉浸专注">
      <button type="button" className="btn absolute right-6 top-6 border border-white/20 bg-transparent text-[#f4f1e8] hover:bg-white/10" onClick={() => setImmersive(false)}>
        <CornersIn size={16} /> 退出沉浸 <kbd className="rounded bg-white/15 px-1 font-mono text-[10px]">ESC</kbd>
      </button>
      <p className="font-mono text-xs uppercase tracking-[0.3em] text-[#a9d8c3]">{timer.phase === "focus" ? "DEEP WORK · 勿扰模式" : "TAKE A BREATH · 休息时间"}</p>
      <p className="mt-8 text-lg text-[#d5e6de]">{timer.subject}</p>
      <div className="mt-4">
        <FocusTimerReadout size="hero" />
      </div>
      <p className="mt-8 text-sm text-[#a9d8c3]">一次只做眼前这一件事。其余的，25 分钟以后再说。</p>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn btn-paper min-h-[50px] px-7 text-base" onClick={() => timerStore.toggle()}>
          {timer.running ? <Pause size={19} weight="fill" /> : <Play size={19} weight="fill" />}
          {timer.running ? "暂停" : "开始"}
        </button>
        <button type="button" className="btn border border-white/25 bg-transparent text-[#f4f1e8] hover:bg-white/10" onClick={toggleNoise}>
          <MusicNotes size={17} /> {noiseOn ? "关闭雨声" : "雨声白噪音"}
        </button>
      </div>
    </div>
  );
}
