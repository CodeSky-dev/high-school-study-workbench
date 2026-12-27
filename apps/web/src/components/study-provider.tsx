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
import { CheckmarkFilled, Close } from "@/components/icons";
import {
  getBrowserStore,
} from "./store-client";
import { getBrowserTimerStore, notifyToast, type TimerStore } from "@/lib/timer-store";
import { noiseEngine } from "@/lib/noise";
import {
  HYDRATION_ANCHOR,
  isNewerIso,
  type AppState,
  type Mistake,
  type StudyStore,
  type Subject,
  type Task,
} from "@study/core";

export type ViewKey = "today" | "planner" | "tasks" | "focus" | "mistakes" | "schedule" | "insights";
export type SyncStatus = "local" | "syncing" | "synced" | "error" | "offline";

interface ToastItem {
  id: number;
  message: string;
}

interface StudyContextValue {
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
  editingTask: Task | null | undefined;
  setEditingTask: (task: Task | null | undefined) => void;
  editingMistake: Mistake | null | undefined;
  setEditingMistake: (mistake: Mistake | null | undefined) => void;
  reviewingMistake: Mistake | null;
  setReviewingMistake: (mistake: Mistake | null) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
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
  const timerStore = useMemo(
    () =>
      getBrowserTimerStore((payload) => {
        store.logFocusSession(payload);
      }),
    [store],
  );
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "light" as const);
  const [view, setView] = useState<ViewKey>("today");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(cloudEnabled ? "syncing" : "local");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [noiseOn, setNoiseOn] = useState(false);
  const [noiseVolume, setNoiseVolumeState] = useState(0.35);
  const [immersive, setImmersive] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null | undefined>(undefined);
  const [editingMistake, setEditingMistake] = useState<Mistake | null | undefined>(undefined);
  const [reviewingMistake, setReviewingMistake] = useState<Mistake | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const lastSyncedVersionRef = useRef<string | null>(null);
  const bootstrappedRef = useRef(false);
  const syncingRef = useRef(false);
  const retrySyncRef = useRef(false);
  const syncNowRef = useRef<() => Promise<void>>(async () => {});

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  // Deterministic during SSR + hydration, then synced to the user's real local clock.
  const nowMs = useSyncExternalStore(subscribeNow, getClientNowBucket, getServerNowBucket);
  const now = useMemo(() => new Date(nowMs), [nowMs]);

  useEffect(() => {
    const timeouts = new Set<number>();
    const onToast = (event: Event) => {
      const custom = event as CustomEvent<{ message?: string }>;
      const message = custom.detail?.message;
      if (!message) return;
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-2), { id, message }]);
      const timer = window.setTimeout(() => {
        timeouts.delete(timer);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3600);
      timeouts.add(timer);
    };
    window.addEventListener("daxue:toast", onToast);
    return () => {
      window.removeEventListener("daxue:toast", onToast);
      for (const timer of timeouts) window.clearTimeout(timer);
    };
  }, []);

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
    [timerStore],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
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
      if (event.key === "?") {
        event.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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
      editingTask,
      setEditingTask,
      editingMistake,
      setEditingMistake,
      reviewingMistake,
      setReviewingMistake,
      settingsOpen,
      setSettingsOpen,
      paletteOpen,
      setPaletteOpen,
    }),
    [
      state,
      store,
      now,
      timerStore,
      view,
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
      editingTask,
      editingMistake,
      reviewingMistake,
      settingsOpen,
      paletteOpen,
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
          <div key={toast.id} role="status" className="toast-item toast-enter pointer-events-auto">
            <span className="flex min-w-0 items-center gap-2.5">
              <CheckmarkFilled size={18} className="shrink-0 text-[var(--p-color-icon-toast-success)]" aria-hidden="true" />
              <span className="min-w-0 break-words">{toast.message}</span>
            </span>
            <button
              type="button"
              className="toast-close"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
              aria-label="关闭通知"
            >
              <Close size={16} aria-hidden="true" />
            </button>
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
