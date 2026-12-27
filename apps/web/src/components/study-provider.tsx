"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useAuth } from "@clerk/nextjs";
import { Bookmark, CheckmarkFilled, Close } from "@/components/icons";
import {
  getBrowserStore,
} from "./store-client";
import { getBrowserTimerStore, notifyToast, type TimerStore } from "@/lib/timer-store";
import { noiseEngine } from "@/lib/noise";
import { tapHaptic } from "@/lib/mobile-motion";
import {
  evaluateMilestones,
  readStoredMilestones,
  writeStoredMilestones,
  type MilestoneStatus,
} from "@/lib/milestones";
import {
  HYDRATION_ANCHOR,
  createDemoExamProfile,
  createDemoExamRecords,
  isNewerIso,
  toDateKey,
  type AppState,
  type ExamRecord,
  type ExamRecordInput,
  type Mistake,
  type StudyStore,
  type Subject,
  type Task,
} from "@study/core";

export type ViewKey = "today" | "planner" | "tasks" | "decompose" | "focus" | "pace" | "mistakes" | "scores" | "schedule" | "insights";
export type SyncStatus = "local" | "syncing" | "synced" | "error" | "offline";

interface ToastItem {
  id: number;
  message: string;
  actionLabel?: string | undefined;
  onAction?: (() => void) | undefined;
  durationMs?: number | undefined;
  tone?: "default" | "success" | "milestone" | undefined;
}

interface UndoEntry {
  id: number;
  label: string;
  undo: () => void;
}

export interface FocusReceiptData {
  minutes: number;
  subject: Subject;
  taskId: string | null;
  pomodorosBefore: number | null;
  pomodorosAfter: number | null;
  goalReachedNow: boolean;
}

export interface StudyContextValue {
  state: AppState;
  store: StudyStore;
  now: Date;
  timerStore: TimerStore;
  view: ViewKey;
  setView: (view: ViewKey) => void;
  clerkEnabled: boolean;
  cloudEnabled: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncNow: () => Promise<void>;
  theme: "light" | "dark";
  toggleTheme: () => void;
  noiseOn: boolean;
  noiseVolume: number;
  toggleNoise: () => void;
  setNoiseVolume: (volume: number) => void;
  immersive: boolean;
  setImmersive: (open: boolean) => void;
  startFocusForTask: (task: Task) => void;
  toggleTask: (task: Task) => void;
  deleteTask: (task: Task) => void;
  deleteMistake: (mistake: Mistake) => void;
  clearAllData: () => void;
  canUndo: boolean;
  undoLast: () => boolean;
  milestones: MilestoneStatus[];
  milestonesOpen: boolean;
  setMilestonesOpen: (open: boolean) => void;
  secretBookmark: boolean;
  unlockSecretBookmark: () => void;
  lastFocusResult: FocusReceiptData | null;
  dismissFocusResult: () => void;
  editingTask: Task | null | undefined;
  setEditingTask: (task: Task | null | undefined) => void;
  editingMistake: Mistake | null | undefined;
  setEditingMistake: (mistake: Mistake | null | undefined) => void;
  reviewingMistake: Mistake | null;
  reviewMode: "single" | "due";
  setReviewingMistake: (mistake: Mistake | null, mode?: "single" | "due") => void;
  settingsOpen: boolean;
  settingsFocusField: string | null;
  setSettingsOpen: (open: boolean) => void;
  openSettings: (fieldId?: string) => void;
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  decomposePreset: { title: string; nonce: number } | null;
  openDecompose: (title: string) => void;
  editingExam: ExamRecord | null | undefined;
  setEditingExam: (exam: ExamRecord | null | undefined) => void;
  examFormSeed: Partial<ExamRecordInput> | null;
  examFormNonce: number;
  openExamModal: (exam: ExamRecord | null, seed?: Partial<ExamRecordInput>) => void;
  viewingExamId: string | null;
  setViewingExamId: (id: string | null) => void;
  examProfileOpen: boolean;
  setExamProfileOpen: (open: boolean) => void;
  calculatorOpen: boolean;
  setCalculatorOpen: (open: boolean) => void;
  calculatorSubject: Subject | null;
  openCalculator: (subject?: Subject) => void;
  deleteExamRecord: (exam: ExamRecord) => void;
  registerUndo: (label: string, undo: () => void) => void;
  loadDemoExams: () => void;
  clearDemoExams: () => void;
  mistakeSourcePreset: { query: string; subject: Subject | null; nonce: number } | null;
  openMistakesForExam: (query: string, subject?: Subject | null) => void;
  paceSubjectPreset: { subject: Subject; nonce: number } | null;
  openPaceForSubject: (subject: Subject) => void;
}

const StudyContext = createContext<StudyContextValue | null>(null);
const listeners = new Set<() => void>();
const SYNC_MARKER_KEY = "daxue.desk.cloud.synced.v1";

interface SyncMarker {
  userId: string;
  updatedAt: string;
}

/** Marker is scoped to the signed-in account: a browser reused by another account
 *  must never treat the previous account's local state as its own unsynced edits. */
function readSyncedMarker(userId: string | null): SyncMarker | null {
  try {
    const raw = window.localStorage.getItem(SYNC_MARKER_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as { userId?: unknown; updatedAt?: unknown };
      if (typeof parsed?.userId === "string" && typeof parsed.updatedAt === "string") {
        return { userId: parsed.userId, updatedAt: parsed.updatedAt };
      }
    } catch {
      // Legacy plain timestamp: migrate it to the current account below.
    }
    return { userId: userId ?? "", updatedAt: raw };
  } catch {
    return null;
  }
}

function writeSyncedMarker(userId: string | null, updatedAt: string): void {
  try {
    window.localStorage.setItem(SYNC_MARKER_KEY, JSON.stringify({ userId: userId ?? "", updatedAt }));
  } catch {
    // Ignore private mode storage errors.
  }
}

function readTheme(): "light" | "dark" {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function describeSyncError(status: number, detail?: string): string {
  if (status === 413) return "数据体积超过 2MB，云端同步失败";
  if (status === 422) return "云端数据校验失败，请检查本地数据";
  switch (detail) {
    case "42P01":
      return "云端数据表未初始化，请执行数据库迁移";
    case "28P01":
    case "28000":
      return "数据库认证失败，请检查 DATABASE_URL";
    case "08006":
    case "08001":
    case "57P01":
      return "数据库连接异常，请稍后重试";
    case "23505":
      return "云端数据存在冲突，请重试同步";
    default:
      return detail ? `云端同步失败（${detail}）` : `云端同步失败（HTTP ${status}）`;
  }
}

async function notifySyncFailure(response: Response): Promise<void> {
  let detail: string | undefined;
  try {
    const body = (await response.json()) as { detail?: unknown; message?: unknown };
    if (typeof body.detail === "string") detail = body.detail;
  } catch {
    // Error responses are optional; fall back to the HTTP status.
  }
  notifyToast(describeSyncError(response.status, detail));
}

function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const NOW_BUCKET_MS = 15_000;
const SERVER_NOW_MS = Math.floor(HYDRATION_ANCHOR.getTime() / NOW_BUCKET_MS) * NOW_BUCKET_MS;

function subscribeNow(listener: () => void): () => void {
  const id = window.setInterval(listener, NOW_BUCKET_MS);
  return () => window.clearInterval(id);
}

function getClientNowBucket(): number {
  return Math.floor(Date.now() / NOW_BUCKET_MS) * NOW_BUCKET_MS;
}

function getServerNowBucket(): number {
  return SERVER_NOW_MS;
}

export function StudyProvider({
  children,
  clerkEnabled,
  cloudEnabled,
  cloudUserId = null,
}: {
  children: ReactNode;
  clerkEnabled: boolean;
  cloudEnabled: boolean;
  cloudUserId?: string | null;
}) {
  const store = useMemo(() => getBrowserStore(), []);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const [lastFocusResult, setLastFocusResult] = useState<FocusReceiptData | null>(null);
  const timerStore = useMemo(
    () =>
      getBrowserTimerStore((payload) => {
        const before = store.getSnapshot();
        const taskBefore = payload.taskId ? before.tasks.find((t) => t.id === payload.taskId) : null;
        store.logFocusSession(payload);
        const after = store.getSnapshot();
        const taskAfter = payload.taskId ? after.tasks.find((t) => t.id === payload.taskId) : null;
        const todayKey = toDateKey(new Date());
        const minutesBefore = before.sessions
          .filter((s) => s.date === todayKey)
          .reduce((sum, s) => sum + s.minutes, 0);
        const minutesAfter = after.sessions
          .filter((s) => s.date === todayKey)
          .reduce((sum, s) => sum + s.minutes, 0);
        setLastFocusResult({
          minutes: payload.minutes,
          subject: payload.subject,
          taskId: payload.taskId,
          pomodorosBefore: taskBefore ? taskBefore.completedPomodoros : null,
          pomodorosAfter: taskAfter ? taskAfter.completedPomodoros : null,
          goalReachedNow: minutesBefore < after.profile.dailyFocusGoalMinutes && minutesAfter >= after.profile.dailyFocusGoalMinutes,
        });
      }),
    [store],
  );
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "light" as const);
  const [view, setViewState] = useState<ViewKey>("today");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(cloudEnabled ? "syncing" : "local");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [noiseOn, setNoiseOn] = useState(false);
  const [noiseVolume, setNoiseVolumeState] = useState(0.35);
  const [immersive, setImmersive] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null | undefined>(undefined);
  const [editingMistake, setEditingMistake] = useState<Mistake | null | undefined>(undefined);
  const [reviewingMistake, setReviewingMistakeState] = useState<Mistake | null>(null);
  const [reviewMode, setReviewMode] = useState<"single" | "due">("single");
  const [settingsOpen, setSettingsOpenState] = useState(false);
  const [settingsFocusField, setSettingsFocusField] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [decomposePreset, setDecomposePreset] = useState<{ title: string; nonce: number } | null>(null);
  const [editingExam, setEditingExam] = useState<ExamRecord | null | undefined>(undefined);
  const [examFormSeed, setExamFormSeed] = useState<Partial<ExamRecordInput> | null>(null);
  const [examFormNonce, setExamFormNonce] = useState(0);
  const [viewingExamId, setViewingExamId] = useState<string | null>(null);
  const [examProfileOpen, setExamProfileOpen] = useState(false);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [calculatorSubject, setCalculatorSubject] = useState<Subject | null>(null);
  const [mistakeSourcePreset, setMistakeSourcePreset] = useState<{ query: string; subject: Subject | null; nonce: number } | null>(null);
  const [paceSubjectPreset, setPaceSubjectPreset] = useState<{ subject: Subject; nonce: number } | null>(null);
  const [milestonesOpen, setMilestonesOpen] = useState(false);
  const [unlockedMilestoneIds, setUnlockedMilestoneIds] = useState<string[]>([]);
  const [secretBookmark, setSecretBookmark] = useState(false);
  const unlockedIdsRef = useRef<string[]>([]);
  const secretBookmarkRef = useRef(false);
  const milestonesReadyRef = useRef(false);
  const lastSyncedVersionRef = useRef<string | null>(null);
  const bootstrappedRef = useRef(false);
  const syncingRef = useRef(false);
  const retrySyncRef = useRef(false);
  const syncNowRef = useRef<() => Promise<void>>(async () => {});

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastTimersRef = useRef<Map<number, number>>(new Map());
  const toastTimingRef = useRef<Map<number, { remaining: number; startedAt: number }>>(new Map());
  const undoStackRef = useRef<UndoEntry[]>([]);
  const undoSeqRef = useRef(0);
  const [canUndo, setCanUndo] = useState(false);
  const undoLastRef = useRef<() => boolean>(() => false);

  // Deterministic during SSR + hydration, then synced to the user's real local clock.
  const nowMs = useSyncExternalStore(subscribeNow, getClientNowBucket, getServerNowBucket);
  const now = useMemo(() => new Date(nowMs), [nowMs]);

  const dismissToast = useCallback((id: number) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    toastTimersRef.current.delete(id);
    toastTimingRef.current.delete(id);
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const scheduleToastDismiss = useCallback((id: number, delay: number) => {
    const existing = toastTimersRef.current.get(id);
    if (existing !== undefined) window.clearTimeout(existing);
    const safeDelay = Math.max(600, delay);
    toastTimingRef.current.set(id, { remaining: safeDelay, startedAt: Date.now() });
    const timer = window.setTimeout(() => {
      toastTimersRef.current.delete(id);
      toastTimingRef.current.delete(id);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, safeDelay);
    toastTimersRef.current.set(id, timer);
  }, []);

  const pauseToastTimer = useCallback((id: number) => {
    const timer = toastTimersRef.current.get(id);
    const timing = toastTimingRef.current.get(id);
    if (timer === undefined || !timing) return;
    window.clearTimeout(timer);
    toastTimersRef.current.delete(id);
    toastTimingRef.current.set(id, {
      remaining: Math.max(800, timing.remaining - (Date.now() - timing.startedAt)),
      startedAt: Date.now(),
    });
  }, []);

  const resumeToastTimer = useCallback((id: number) => {
    const timing = toastTimingRef.current.get(id);
    if (!timing || toastTimersRef.current.has(id)) return;
    scheduleToastDismiss(id, timing.remaining);
  }, [scheduleToastDismiss]);

  useEffect(() => {
    const timers = toastTimersRef.current;
    const timings = toastTimingRef.current;
    const onToast = (event: Event) => {
      const custom = event as CustomEvent<{
        message?: string;
        actionLabel?: string;
        onAction?: () => void;
        durationMs?: number;
        tone?: ToastItem["tone"];
      }>;
      const message = custom.detail?.message;
      if (!message) return;
      const id = Date.now() + Math.floor(Math.random() * 100000);
      const hasAction = Boolean(custom.detail?.actionLabel && custom.detail?.onAction);
      const durationMs = custom.detail?.durationMs ?? (hasAction ? 7000 : 3600);
      setToasts((prev) => [
        ...prev.slice(-2),
        {
          id,
          message,
          actionLabel: custom.detail?.actionLabel,
          onAction: custom.detail?.onAction,
          durationMs,
          tone: custom.detail?.tone ?? "default",
        },
      ]);
      scheduleToastDismiss(id, durationMs);
    };
    window.addEventListener("daxue:toast", onToast);
    return () => {
      window.removeEventListener("daxue:toast", onToast);
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
      timings.clear();
    };
  }, [scheduleToastDismiss]);

  const syncNow = useCallback(async () => {
    if (!cloudEnabled) {
      setSyncStatus("local");
      notifyToast("当前数据已自动保存在本机浏览器");
      return;
    }
    if (syncingRef.current) return;
    syncingRef.current = true;
    setSyncStatus("syncing");
    try {
      // Capture the exact version being uploaded; a local edit during the request
      // must not be marked as synced, otherwise it would never be pushed to cloud.
      const snapshot = store.getSnapshot();
      const sentUpdatedAt = snapshot.updatedAt;
      const response = await fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(snapshot),
      });
      if (response.status === 409) {
        const body = (await response.json()) as { state?: AppState | null };
        if (body.state) {
          if (isNewerIso(store.getSnapshot().updatedAt, body.state.updatedAt)) {
            // The user edited locally while the PUT was in flight; retry with
            // those newer edits instead of discarding them on conflict.
            retrySyncRef.current = true;
            return;
          }
          lastSyncedVersionRef.current = body.state.updatedAt;
          store.applyRemoteState(body.state, true);
          writeSyncedMarker(cloudUserId, body.state.updatedAt);
          setSyncStatus("synced");
          setLastSyncedAt(new Date().toISOString());
          return;
        }
        setSyncStatus("error");
        return;
      }
      if (!response.ok) {
        setSyncStatus(response.status === 401 ? "offline" : "error");
        if (response.status !== 401) await notifySyncFailure(response);
        return;
      }
      const body = (await response.json()) as { updatedAt?: string };
      lastSyncedVersionRef.current = sentUpdatedAt;
      writeSyncedMarker(cloudUserId, sentUpdatedAt);
      setSyncStatus("synced");
      if (body.updatedAt) setLastSyncedAt(body.updatedAt);
      if (store.getSnapshot().updatedAt !== sentUpdatedAt) {
        // syncingRef is still true here, so calling syncNow() directly would be
        // dropped; let the finally block re-run it after the flag is cleared.
        retrySyncRef.current = true;
      }
    } catch {
      setSyncStatus("error");
    } finally {
      syncingRef.current = false;
      if (retrySyncRef.current) {
        retrySyncRef.current = false;
        void syncNowRef.current();
      }
    }
  }, [cloudEnabled, cloudUserId, store]);

  useEffect(() => {
    syncNowRef.current = syncNow;
  }, [syncNow]);

  const [prevCloudEnabled, setPrevCloudEnabled] = useState(cloudEnabled);
  if (cloudEnabled !== prevCloudEnabled) {
    setPrevCloudEnabled(cloudEnabled);
    if (!cloudEnabled) {
      setSyncStatus("local");
      setLastSyncedAt(null);
    }
  }

  useEffect(() => {
    if (!cloudEnabled) {
      bootstrappedRef.current = false;
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    bootstrappedRef.current = false;

    async function bootstrapCloud() {
      setSyncStatus("syncing");
      syncingRef.current = true;
      try {
        const response = await fetch("/api/state", { cache: "no-store", signal: controller.signal });
        if (!response.ok) {
          if (!cancelled) {
            setSyncStatus(response.status === 401 ? "offline" : "error");
            if (response.status !== 401) await notifySyncFailure(response);
          }
          return;
        }
        const body = (await response.json()) as { state?: AppState | null };
        if (cancelled) return;
        const local = store.getSnapshot();
        const syncedMarker = readSyncedMarker(cloudUserId);
        // A marker written by another account on this browser says nothing about
        // this account's data, so its local state must never be uploaded.
        const markerBelongsToAccount =
          syncedMarker === null || syncedMarker.userId === "" || syncedMarker.userId === (cloudUserId ?? "");
        const hasUnsyncedEdits =
          syncedMarker !== null && markerBelongsToAccount && syncedMarker.updatedAt !== local.updatedAt;

        const pushLocal = async (snapshot: AppState): Promise<boolean> => {
          const pushResponse = await fetch("/api/state", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(snapshot),
            signal: controller.signal,
          });
          if (pushResponse.status === 409) {
            const conflict = (await pushResponse.json()) as { state?: AppState | null };
            if (conflict.state) {
              store.applyRemoteState(conflict.state, true);
              lastSyncedVersionRef.current = conflict.state.updatedAt;
              writeSyncedMarker(cloudUserId, conflict.state.updatedAt);
              return true;
            }
          }
          if (!pushResponse.ok) {
            if (!cancelled) {
              setSyncStatus(pushResponse.status === 401 ? "offline" : "error");
              if (pushResponse.status !== 401) await notifySyncFailure(pushResponse);
            }
            return false;
          }
          lastSyncedVersionRef.current = snapshot.updatedAt;
          writeSyncedMarker(cloudUserId, snapshot.updatedAt);
          return true;
        };

        if (body.state && hasUnsyncedEdits && isNewerIso(local.updatedAt, body.state.updatedAt)) {
          // Preserve offline edits made after the last confirmed sync instead of discarding them.
          if (!(await pushLocal(local))) return;
        } else if (body.state) {
          store.applyRemoteState(body.state, true);
          lastSyncedVersionRef.current = store.getSnapshot().updatedAt;
          writeSyncedMarker(cloudUserId, lastSyncedVersionRef.current);
        } else {
          if (!(await pushLocal(local))) return;
        }
        bootstrappedRef.current = true;
        if (!cancelled) {
          setSyncStatus("synced");
          setLastSyncedAt(new Date().toISOString());
        }
        // Edits made while bootstrap was in flight were ignored by the debounce
        // subscription; push them now instead of leaving them unsynced forever.
        if (store.getSnapshot().updatedAt !== lastSyncedVersionRef.current) {
          retrySyncRef.current = true;
        }
      } catch (error) {
        if ((error as Error).name !== "AbortError" && !cancelled) setSyncStatus("error");
      } finally {
        syncingRef.current = false;
        if (retrySyncRef.current && !cancelled) {
          retrySyncRef.current = false;
          void syncNowRef.current();
        }
      }
    }
    void bootstrapCloud();

    let timerId: number | undefined;
    const unsubscribe = store.subscribe(() => {
      if (!bootstrappedRef.current) return;
      if (store.getSnapshot().updatedAt === lastSyncedVersionRef.current) return;
      if (timerId !== undefined) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        void syncNow();
      }, 1000);
    });

    return () => {
      cancelled = true;
      controller.abort();
      unsubscribe();
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [cloudEnabled, cloudUserId, store, syncNow]);

  const setView = useCallback((next: ViewKey) => {
    setViewState(next);
  }, []);

  const setSettingsOpen = useCallback((open: boolean) => {
    setSettingsOpenState(open);
    if (!open) setSettingsFocusField(null);
  }, []);

  const openSettings = useCallback((fieldId?: string) => {
    setSettingsFocusField(fieldId ?? null);
    setSettingsOpenState(true);
  }, []);

  const setReviewingMistake = useCallback((mistake: Mistake | null, mode: "single" | "due" = "single") => {
    if (mistake) setReviewMode(mode);
    setReviewingMistakeState(mistake);
  }, []);

  const dismissFocusResult = useCallback(() => setLastFocusResult(null), []);

  const openDecompose = useCallback((title: string) => {
    setDecomposePreset({ title: title.slice(0, 120), nonce: Date.now() + Math.floor(Math.random() * 1000) });
    setViewState("decompose");
  }, []);

  const pushUndo = useCallback((label: string, undo: () => void): UndoEntry => {
    undoSeqRef.current += 1;
    const entry: UndoEntry = { id: undoSeqRef.current, label, undo };
    undoStackRef.current = [...undoStackRef.current.slice(-9), entry];
    setCanUndo(true);
    return entry;
  }, []);

  const runUndoEntry = useCallback((entry: UndoEntry) => {
    const exists = undoStackRef.current.some((item) => item.id === entry.id);
    if (!exists) return;
    undoStackRef.current = undoStackRef.current.filter((item) => item.id !== entry.id);
    setCanUndo(undoStackRef.current.length > 0);
    entry.undo();
    tapHaptic(10);
    notifyToast(`已撤销：${entry.label}`);
  }, []);

  const undoLast = useCallback((): boolean => {
    const entry = undoStackRef.current[undoStackRef.current.length - 1];
    if (!entry) return false;
    runUndoEntry(entry);
    return true;
  }, [runUndoEntry]);

  useEffect(() => {
    undoLastRef.current = undoLast;
  }, [undoLast]);

  const withUndoToast = useCallback((message: string, label: string, undo: () => void, durationMs = 7000) => {
    const entry = pushUndo(label, undo);
    notifyToast(message, {
      actionLabel: "撤销",
      durationMs,
      onAction: () => runUndoEntry(entry),
    });
  }, [pushUndo, runUndoEntry]);

  const toggleTask = useCallback((task: Task) => {
    store.toggleTask(task.id);
    if (!task.completed) {
      tapHaptic(12);
      withUndoToast(`已完成：${task.title}`, "任务完成状态", () => store.restoreTask(task));
    } else {
      withUndoToast(`已恢复为未完成：${task.title}`, "任务恢复", () => store.restoreTask(task), 5000);
    }
  }, [store, withUndoToast]);

  const deleteTaskWithUndo = useCallback((task: Task) => {
    store.deleteTask(task.id);
    withUndoToast(`已删除任务：${task.title}`, "删除任务", () => store.restoreTask(task));
  }, [store, withUndoToast]);

  const deleteMistakeWithUndo = useCallback((mistake: Mistake) => {
    store.deleteMistake(mistake.id);
    withUndoToast(`已删除错题：${mistake.title}`, "删除错题", () => store.restoreMistake(mistake));
  }, [store, withUndoToast]);

  const clearAllData = useCallback(() => {
    const snapshot = store.getSnapshot();
    store.clearAll();
    withUndoToast("已清空全部学习数据", "清空数据", () => store.replaceState(snapshot), 9000);
  }, [store, withUndoToast]);

  const openExamModal = useCallback((exam: ExamRecord | null, seed?: Partial<ExamRecordInput>) => {
    setExamFormSeed(seed ? { ...seed } : null);
    setExamFormNonce((n) => n + 1);
    setViewingExamId(null);
    setEditingExam(exam);
  }, []);

  const openCalculator = useCallback((subject?: Subject) => {
    setCalculatorSubject(subject ?? null);
    setCalculatorOpen(true);
  }, []);

  const deleteExamRecordWithUndo = useCallback((exam: ExamRecord) => {
    store.deleteExamRecord(exam.id);
    setViewingExamId((prev) => (prev === exam.id ? null : prev));
    withUndoToast(`已删除考试：${exam.name}`, "删除考试", () => store.restoreExamRecord(exam));
  }, [store, withUndoToast]);

  const registerUndo = useCallback((label: string, undo: () => void) => {
    pushUndo(label, undo);
  }, [pushUndo]);

  const loadDemoExams = useCallback(() => {
    const snapshot = store.getSnapshot();
    const prevWorkspace = { examProfile: snapshot.examProfile, examRecords: snapshot.examRecords };
    const profile = snapshot.examProfile ?? createDemoExamProfile();
    const realRecords = snapshot.examRecords.filter((r) => !r.isDemo);
    const demoRecords = createDemoExamRecords(new Date(), profile);
    const merged = [...demoRecords, ...realRecords].slice(0, 120);
    store.restoreExamWorkspace({ examProfile: profile, examRecords: merged });
    withUndoToast("已载入 7 场演示考试，不影响真实记录", "载入演示成绩", () =>
      store.restoreExamWorkspace(prevWorkspace),
    );
  }, [store, withUndoToast]);

  const clearDemoExams = useCallback(() => {
    const snapshot = store.getSnapshot();
    const prevWorkspace = { examProfile: snapshot.examProfile, examRecords: snapshot.examRecords };
    store.clearDemoExamRecords();
    withUndoToast("已清除全部演示考试成绩", "清除演示成绩", () =>
      store.restoreExamWorkspace(prevWorkspace),
    );
  }, [store, withUndoToast]);

  const openMistakesForExam = useCallback((query: string, subject: Subject | null = null) => {
    setMistakeSourcePreset({ query, subject, nonce: Date.now() + Math.floor(Math.random() * 1000) });
    setViewState("mistakes");
  }, []);

  const openPaceForSubject = useCallback((subject: Subject) => {
    setPaceSubjectPreset({ subject, nonce: Date.now() + Math.floor(Math.random() * 1000) });
    setViewState("pace");
  }, []);

  // Milestones: hydrate persisted stamps silently (backfilling already-earned ones
  // without toast spam), then celebrate only genuinely new unlocks.
  useEffect(() => {
    const stored = readStoredMilestones();
    secretBookmarkRef.current = stored.secretBookmark;
    const backfilled = evaluateMilestones(store.getSnapshot(), stored.unlockedIds, new Date())
      .filter((item) => item.earned)
      .map((item) => item.id);
    const mergedIds = Array.from(new Set([...stored.unlockedIds, ...backfilled]));
    unlockedIdsRef.current = mergedIds;
    /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration from localStorage after mount to avoid SSR mismatch */
    setUnlockedMilestoneIds(mergedIds);
    setSecretBookmark(stored.secretBookmark);
    /* eslint-enable react-hooks/set-state-in-effect */
    writeStoredMilestones({ unlockedIds: mergedIds, secretBookmark: stored.secretBookmark });
    milestonesReadyRef.current = true;
  }, [store]);

  const milestones = useMemo(
    () => evaluateMilestones(state, unlockedMilestoneIds, now),
    [state, unlockedMilestoneIds, now],
  );

  useEffect(() => {
    if (!milestonesReadyRef.current) return;
    const current = evaluateMilestones(state, unlockedIdsRef.current, new Date());
    const newlyEarned = current.filter((item) => item.earned && !unlockedIdsRef.current.includes(item.id));
    if (newlyEarned.length === 0) return;

    const nextIds = Array.from(new Set([...unlockedIdsRef.current, ...newlyEarned.map((item) => item.id)]));
    unlockedIdsRef.current = nextIds;
    setUnlockedMilestoneIds(nextIds);
    writeStoredMilestones({ unlockedIds: nextIds, secretBookmark: secretBookmarkRef.current });
    tapHaptic(14);

    const first = newlyEarned[0]!;
    notifyToast(
      newlyEarned.length > 1
        ? `解锁 ${newlyEarned.length} 枚学习印记，最新：${first.title}`
        : `解锁学习印记 · ${first.title}`,
      {
        tone: "milestone",
        durationMs: 7000,
        actionLabel: "查看印记",
        onAction: () => setMilestonesOpen(true),
      },
    );
  }, [state]);

  const unlockSecretBookmark = useCallback(() => {
    if (secretBookmarkRef.current) {
      notifyToast("梅花书签已点亮，可在学习印记中查看", {
        tone: "milestone",
        actionLabel: "查看印记",
        onAction: () => setMilestonesOpen(true),
      });
      return;
    }
    secretBookmarkRef.current = true;
    setSecretBookmark(true);
    const nextIds = Array.from(new Set([...unlockedIdsRef.current, "secret-bookmark"]));
    unlockedIdsRef.current = nextIds;
    setUnlockedMilestoneIds(nextIds);
    writeStoredMilestones({ unlockedIds: nextIds, secretBookmark: true });
    tapHaptic(14);
    notifyToast("发现隐藏彩蛋：梅花书签已点亮", {
      tone: "milestone",
      durationMs: 7000,
      actionLabel: "查看印记",
      onAction: () => setMilestonesOpen(true),
    });
  }, []);

  useEffect(() => {
    const unlockAudio = () => noiseEngine.prepareCueAudio();
    window.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
    window.addEventListener("keydown", unlockAudio, { once: true });

    const sequence = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
    let buffer: string[] = [];
    const onSecretKeys = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      buffer = [...buffer, event.key.toLowerCase()].slice(-sequence.length);
      if (buffer.length === sequence.length && buffer.every((key, i) => key === sequence[i]!.toLowerCase())) {
        buffer = [];
        unlockSecretBookmark();
      }
    };
    window.addEventListener("keydown", onSecretKeys);
    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      window.removeEventListener("keydown", onSecretKeys);
    };
  }, [unlockSecretBookmark]);

  const toggleTheme = useCallback(() => {
    const next = readTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem("daxue.desk.theme", next);
    } catch {
      // Ignore private mode storage errors.
    }
    for (const listener of listeners) listener();
  }, []);

  useEffect(() => {
    if (noiseOn) noiseEngine.start();
    else noiseEngine.stop();
  }, [noiseOn]);

  const toggleNoise = useCallback(() => {
    setNoiseOn((prev) => !prev);
  }, []);

  const setNoiseVolume = useCallback((volume: number) => {
    setNoiseVolumeState(volume);
    noiseEngine.setVolume(volume);
  }, []);

  const startFocusForTask = useCallback(
    (task: Task) => {
      timerStore.startFocus(task.id, task.subject as Subject);
      setView("focus");
      notifyToast(`开始专注：${task.title}`);
    },
    [timerStore, setView],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "z") {
        const target = event.target as HTMLElement | null;
        if (!target?.closest("input, textarea, select, [contenteditable='true']")) {
          if (undoLastRef.current()) event.preventDefault();
        }
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      // Do not stack another modal or command palette on top of an open dialog.
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.key === "n" || event.key === "N") {
        event.preventDefault();
        setEditingTask(null);
      }
      if (event.key === "e" || event.key === "E") {
        event.preventDefault();
        openExamModal(null);
      }
      if (event.key === "?") {
        event.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openExamModal]);

  const value = useMemo<StudyContextValue>(
    () => ({
      state,
      store,
      now,
      timerStore,
      view,
      setView,
      clerkEnabled,
      cloudEnabled,
      syncStatus,
      lastSyncedAt,
      syncNow,
      theme,
      toggleTheme,
      noiseOn,
      noiseVolume,
      toggleNoise,
      setNoiseVolume,
      immersive,
      setImmersive,
      startFocusForTask,
      toggleTask,
      deleteTask: deleteTaskWithUndo,
      deleteMistake: deleteMistakeWithUndo,
      clearAllData,
      canUndo,
      undoLast,
      milestones,
      milestonesOpen,
      setMilestonesOpen,
      secretBookmark,
      unlockSecretBookmark,
      lastFocusResult,
      dismissFocusResult,
      editingTask,
      setEditingTask,
      editingMistake,
      setEditingMistake,
      reviewingMistake,
      reviewMode,
      setReviewingMistake,
      settingsOpen,
      settingsFocusField,
      setSettingsOpen,
      openSettings,
      paletteOpen,
      setPaletteOpen,
      decomposePreset,
      openDecompose,
      editingExam,
      setEditingExam,
      examFormSeed,
      examFormNonce,
      openExamModal,
      viewingExamId,
      setViewingExamId,
      examProfileOpen,
      setExamProfileOpen,
      calculatorOpen,
      setCalculatorOpen,
      calculatorSubject,
      openCalculator,
      deleteExamRecord: deleteExamRecordWithUndo,
      registerUndo,
      loadDemoExams,
      clearDemoExams,
      mistakeSourcePreset,
      openMistakesForExam,
      paceSubjectPreset,
      openPaceForSubject,
    }),
    [
      state,
      store,
      now,
      timerStore,
      view,
      setView,
      clerkEnabled,
      cloudEnabled,
      syncStatus,
      lastSyncedAt,
      syncNow,
      theme,
      toggleTheme,
      noiseOn,
      noiseVolume,
      toggleNoise,
      setNoiseVolume,
      immersive,
      startFocusForTask,
      toggleTask,
      deleteTaskWithUndo,
      deleteMistakeWithUndo,
      clearAllData,
      canUndo,
      undoLast,
      milestones,
      milestonesOpen,
      secretBookmark,
      unlockSecretBookmark,
      lastFocusResult,
      dismissFocusResult,
      editingTask,
      editingMistake,
      reviewingMistake,
      reviewMode,
      setReviewingMistake,
      settingsOpen,
      settingsFocusField,
      setSettingsOpen,
      openSettings,
      paletteOpen,
      decomposePreset,
      openDecompose,
      editingExam,
      examFormSeed,
      examFormNonce,
      openExamModal,
      viewingExamId,
      examProfileOpen,
      calculatorOpen,
      calculatorSubject,
      openCalculator,
      deleteExamRecordWithUndo,
      registerUndo,
      loadDemoExams,
      clearDemoExams,
      mistakeSourcePreset,
      openMistakesForExam,
      paceSubjectPreset,
      openPaceForSubject,
    ],
  );

  return (
    <StudyContext.Provider value={value}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:text-[var(--on-brand)]"
      >
        跳到主要内容
      </a>
      {children}
      <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed bottom-20 right-4 z-[80] flex flex-col items-end gap-2 lg:bottom-6">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="toast-item toast-enter pointer-events-auto"
            data-tone={toast.tone ?? "default"}
            onMouseEnter={() => pauseToastTimer(toast.id)}
            onMouseLeave={() => resumeToastTimer(toast.id)}
            onFocus={() => pauseToastTimer(toast.id)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                resumeToastTimer(toast.id);
              }
            }}
          >
            <span className="flex min-w-0 flex-1 items-center gap-2.5">
              {toast.tone === "milestone" ? (
                <Bookmark size={18} className="shrink-0 text-[var(--p-color-text-link-inverse)]" aria-hidden="true" />
              ) : (
                <CheckmarkFilled size={18} className="shrink-0 text-[var(--p-color-icon-toast-success)]" aria-hidden="true" />
              )}
              <span className="line-clamp-2 min-w-0 break-words">{toast.message}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {toast.actionLabel && toast.onAction ? (
                <button
                  type="button"
                  className="toast-action"
                  onClick={() => {
                    toast.onAction?.();
                    dismissToast(toast.id);
                  }}
                >
                  {toast.actionLabel}
                </button>
              ) : null}
              <button
                type="button"
                className="toast-close"
                onClick={() => dismissToast(toast.id)}
                aria-label="关闭通知"
              >
                <Close size={16} aria-hidden="true" />
              </button>
            </span>
          </div>
        ))}
      </div>
    </StudyContext.Provider>
  );
}

export function useStudy(): StudyContextValue {
  const context = useContext(StudyContext);
  if (!context) throw new Error("useStudy must be used within StudyProvider");
  return context;
}

/** Bridges Clerk's live auth state into StudyProvider so sign-in/sign-out enables cloud sync immediately. */
export function StudyCloudGate({
  children,
  serverCloudEnabled,
}: {
  children: ReactNode;
  serverCloudEnabled: boolean;
}) {
  const { isSignedIn, userId } = useAuth();
  return (
    <StudyProvider clerkEnabled cloudEnabled={serverCloudEnabled && Boolean(isSignedIn)} cloudUserId={userId ?? null}>
      {children}
    </StudyProvider>
  );
}
