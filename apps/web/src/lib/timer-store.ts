import { POMODORO_PRESETS, SUBJECTS, type Subject } from "@study/core";
import { noiseEngine } from "./noise";

export type PresetId = (typeof POMODORO_PRESETS)[number]["id"];

export interface TimerSnapshot {
  phase: "focus" | "rest";
  presetId: PresetId;
  durationSeconds: number;
  remainingSeconds: number;
  running: boolean;
  subject: Subject;
  taskId: string | null;
  startedAt: string | null;
  completedCount: number;
}

interface TimerCallbacks {
  onFocusComplete: (payload: {
    subject: Subject;
    minutes: number;
    mode: "pomodoro" | "long" | "custom";
    taskId: string | null;
  }) => void;
  onNotify: (message: string) => void;
}

const TIMER_STORAGE_KEY = "daxue.desk.timer.v1";
const DEFAULT_PRESET = POMODORO_PRESETS[0];

function defaultSnapshot(): TimerSnapshot {
  return {
    phase: "focus",
    presetId: DEFAULT_PRESET.id,
    durationSeconds: DEFAULT_PRESET.focus,
    remainingSeconds: DEFAULT_PRESET.focus,
    running: false,
    subject: "数学",
    taskId: null,
    startedAt: null,
    completedCount: 0,
  };
}

function getPreset(id: PresetId) {
  return POMODORO_PRESETS.find((p) => p.id === id) ?? DEFAULT_PRESET;
}

function safeNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) return fallback;
  return value;
}

const SERVER_TIMER_SNAPSHOT = defaultSnapshot();

export class TimerStore {
  private snapshot: TimerSnapshot;
  private readonly listeners = new Set<() => void>();
  private endsAt: number | null = null;
  private interval: number | null = null;
  private readonly callbacks: TimerCallbacks;
  private readonly persist: boolean;

  constructor(callbacks: TimerCallbacks, persist = true) {
    this.callbacks = callbacks;
    this.persist = persist;
    this.snapshot = this.hydrate();
  }

  private hydrate(): TimerSnapshot {
    const fallback = defaultSnapshot();
    if (typeof window === "undefined" || !this.persist) return fallback;
    try {
      const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<TimerSnapshot> & { endsAt?: number | null };
      const preset = getPreset((parsed.presetId ?? "pomodoro") as PresetId);
      const durationSeconds = safeNumber(parsed.durationSeconds, preset.focus, 60, 7200);
      const endsAt = typeof parsed.endsAt === "number" && Number.isFinite(parsed.endsAt) ? parsed.endsAt : null;
      const secondsLeft = endsAt === null ? 0 : Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      const running = Boolean(parsed.running) && endsAt !== null && secondsLeft > 0;
      const base: TimerSnapshot = {
        ...fallback,
        presetId: preset.id,
        phase: parsed.phase === "rest" ? "rest" : "focus",
        durationSeconds,
        remainingSeconds: running
          ? Math.min(secondsLeft, durationSeconds)
          : safeNumber(parsed.remainingSeconds, durationSeconds, 1, durationSeconds),
        subject: SUBJECTS.includes(parsed.subject as Subject) ? (parsed.subject as Subject) : "数学",
        taskId: typeof parsed.taskId === "string" ? parsed.taskId : null,
        startedAt: typeof parsed.startedAt === "string" ? parsed.startedAt : null,
        completedCount: Math.floor(safeNumber(parsed.completedCount, 0, 0, 10000)),
        running,
      };
      if (parsed.running && endsAt !== null && secondsLeft === 0) {
        // Clear stale timer state so the next start does not immediately complete.
        base.remainingSeconds = base.durationSeconds;
        this.endsAt = null;
        this.snapshot = base;
        this.save();
        return base;
      }
      if (running && endsAt !== null) {
        this.endsAt = endsAt;
        this.ensureTicker();
      }
      return base;
    } catch {
      return fallback;
    }
  }

  private save(): void {
    if (typeof window === "undefined" || !this.persist) return;
    try {
      window.localStorage.setItem(
        TIMER_STORAGE_KEY,
        JSON.stringify({ ...this.snapshot, endsAt: this.endsAt }),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }

  private patch(next: Partial<TimerSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...next };
    this.save();
    for (const listener of this.listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): TimerSnapshot => this.snapshot;
  getServerSnapshot = (): TimerSnapshot => SERVER_TIMER_SNAPSHOT;

  private ensureTicker(): void {
    if (this.interval !== null || typeof window === "undefined") return;
    this.interval = window.setInterval(() => this.tick(), 250);
  }

  private stopTicker(): void {
    if (this.interval !== null && typeof window !== "undefined") {
      window.clearInterval(this.interval);
      this.interval = null;
    }
  }

  private tick(): void {
    if (!this.snapshot.running || this.endsAt === null) return;
    const remaining = Math.max(0, Math.ceil((this.endsAt - Date.now()) / 1000));
    if (remaining > 0) {
      if (remaining !== this.snapshot.remainingSeconds) this.patch({ remainingSeconds: remaining });
      return;
    }

    this.stopTicker();
    if (this.snapshot.phase === "focus") {
      const minutes = Math.max(1, Math.round(this.snapshot.durationSeconds / 60));
      const mode = getPreset(this.snapshot.presetId).mode;
      this.callbacks.onFocusComplete({
        subject: this.snapshot.subject,
        minutes,
        mode,
        taskId: this.snapshot.taskId,
      });
      noiseEngine.chime();
      const preset = getPreset(this.snapshot.presetId);
      this.endsAt = null;
      this.patch({
        phase: "rest",
        durationSeconds: preset.rest,
        remainingSeconds: preset.rest,
        running: false,
        startedAt: null,
        completedCount: this.snapshot.completedCount + 1,
      });
      this.callbacks.onNotify(`完成 ${minutes} 分钟专注，起身活动一下吧`);
      return;
    }

    const preset = getPreset(this.snapshot.presetId);
    this.endsAt = null;
    this.patch({
      phase: "focus",
      durationSeconds: preset.focus,
      remainingSeconds: preset.focus,
      running: false,
      startedAt: null,
    });
    this.callbacks.onNotify("休息结束，准备好就开始下一段");
  }

  toggle(): void {
    if (this.snapshot.running) {
      const remaining = this.endsAt ? Math.max(0, Math.ceil((this.endsAt - Date.now()) / 1000)) : this.snapshot.remainingSeconds;
      if (remaining === 0) {
        // Let the normal completion path run instead of clamping back to 1s
        // (which would let a user pause forever right before the timer ends).
        this.tick();
        return;
      }
      this.endsAt = null;
      this.stopTicker();
      this.patch({ running: false, remainingSeconds: remaining });
      return;
    }
    const remaining = this.snapshot.remainingSeconds > 0 ? this.snapshot.remainingSeconds : this.snapshot.durationSeconds;
    this.endsAt = Date.now() + remaining * 1000;
    this.ensureTicker();
    this.patch({
      running: true,
      remainingSeconds: remaining,
      startedAt: this.snapshot.startedAt ?? new Date().toISOString(),
    });
  }

  reset(): void {
    this.endsAt = null;
    this.stopTicker();
    this.patch({ running: false, remainingSeconds: this.snapshot.durationSeconds, startedAt: null });
  }

  setPreset(id: PresetId): void {
    const preset = getPreset(id);
    this.endsAt = null;
    this.stopTicker();
    this.patch({
      presetId: preset.id,
      phase: "focus",
      durationSeconds: preset.focus,
      remainingSeconds: preset.focus,
      running: false,
      startedAt: null,
    });
  }

  setCustomMinutes(minutes: number): void {
    const safe = Math.max(5, Math.min(120, Math.round(minutes)));
    this.endsAt = null;
    this.stopTicker();
    this.patch({
      presetId: "sprint",
      phase: "focus",
      durationSeconds: safe * 60,
      remainingSeconds: safe * 60,
      running: false,
      startedAt: null,
    });
  }

  bindTarget(taskId: string | null, subject: Subject): void {
    this.patch({ taskId, subject });
  }

  /**
   * Start a fresh focus block bound to a task. Calling reset()/toggle() is not
   * enough: when the timer is in the rest phase those keep the rest duration, so
   * the user would silently run a break timer that never records a session.
   */
  startFocus(taskId: string | null, subject: Subject): void {
    const focusSeconds =
      this.snapshot.phase === "focus" ? this.snapshot.durationSeconds : getPreset(this.snapshot.presetId).focus;
    this.endsAt = null;
    this.stopTicker();
    this.patch({
      phase: "focus",
      durationSeconds: focusSeconds,
      remainingSeconds: focusSeconds,
      running: false,
      startedAt: null,
      taskId,
      subject,
    });
    this.toggle();
  }

  skipPhase(): void {
    this.endsAt = null;
    this.stopTicker();
    const preset = getPreset(this.snapshot.presetId);
    const nextPhase = this.snapshot.phase === "focus" ? "rest" : "focus";
    this.patch({
      phase: nextPhase,
      durationSeconds: nextPhase === "focus" ? preset.focus : preset.rest,
      remainingSeconds: nextPhase === "focus" ? preset.focus : preset.rest,
      running: false,
      startedAt: null,
    });
  }

  finishEarly(): number {
    const elapsedSeconds = this.snapshot.durationSeconds - this.snapshot.remainingSeconds;
    const minutes = Math.floor(elapsedSeconds / 60);
    const isFocus = this.snapshot.phase === "focus";
    const shouldRecord = isFocus && minutes >= 1;
    this.endsAt = null;
    this.stopTicker();
    this.patch({
      running: false,
      remainingSeconds: this.snapshot.durationSeconds,
      startedAt: null,
      completedCount: shouldRecord ? this.snapshot.completedCount + 1 : this.snapshot.completedCount,
    });
    if (shouldRecord) {
      this.callbacks.onFocusComplete({
        subject: this.snapshot.subject,
        minutes: Math.min(180, minutes),
        mode: getPreset(this.snapshot.presetId).mode,
        taskId: this.snapshot.taskId,
      });
      this.callbacks.onNotify(`已记录 ${minutes} 分钟专注`);
    } else {
      this.callbacks.onNotify(isFocus ? "专注不足 1 分钟，未计入时长" : "已结束休息");
    }
    return minutes;
  }
}

let browserTimer: TimerStore | null = null;

export interface ToastOptions {
  actionLabel?: string | undefined;
  onAction?: (() => void) | undefined;
  durationMs?: number | undefined;
  tone?: "default" | "success" | "milestone" | undefined;
}

export function notifyToast(message: string, options?: ToastOptions): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("daxue:toast", {
      detail: {
        message,
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
        durationMs: options?.durationMs,
        tone: options?.tone ?? "default",
      },
    }),
  );
}

export function getBrowserTimerStore(
  onFocusComplete: TimerCallbacks["onFocusComplete"],
): TimerStore {
  if (!browserTimer) {
    browserTimer = new TimerStore({ onFocusComplete, onNotify: notifyToast });
  }
  return browserTimer;
}
