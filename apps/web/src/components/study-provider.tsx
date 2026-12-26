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
import { CheckmarkFilled, Close } from "@carbon/icons-react";
import {
  getBrowserStore,
} from "./store-client";
import { getBrowserTimerStore, notifyToast, type TimerStore } from "@/lib/timer-store";
import { noiseEngine } from "@/lib/noise";
import type { AppState, Mistake, StudyStore, Subject, Task } from "@study/core";

export type ViewKey = "today" | "planner" | "tasks" | "focus" | "mistakes" | "schedule" | "insights";
export type SyncStatus = "local" | "syncing" | "synced" | "error" | "offline";

interface ToastItem {
  id: number;
  message: string;
}

interface StudyContextValue {
  state: AppState;
  store: StudyStore;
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

function readTheme(): "light" | "dark" {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function StudyProvider({
  children,
  clerkEnabled,
  cloudEnabled,
}: {
  children: ReactNode;
  clerkEnabled: boolean;
  cloudEnabled: boolean;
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

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const onToast = (event: Event) => {
      const custom = event as CustomEvent<{ message?: string }>;
      const message = custom.detail?.message;
      if (!message) return;
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-2), { id, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3600);
    };
    window.addEventListener("daxue:toast", onToast);
    return () => window.removeEventListener("daxue:toast", onToast);
  }, []);

  const syncNow = useCallback(async () => {
    if (!cloudEnabled) {
      setSyncStatus("local");
      notifyToast("当前数据已自动保存在本机浏览器");
      return;
    }
    setSyncStatus("syncing");
    try {
      const response = await fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(store.getSnapshot()),
      });
      if (!response.ok) {
        setSyncStatus(response.status === 401 ? "offline" : "error");
        return;
      }
      const body = (await response.json()) as { updatedAt?: string };
      lastSyncedVersionRef.current = store.getSnapshot().updatedAt;
      setSyncStatus("synced");
      if (body.updatedAt) setLastSyncedAt(body.updatedAt);
    } catch {
      setSyncStatus("error");
    }
  }, [cloudEnabled, store]);

  useEffect(() => {
    if (!cloudEnabled) return;

    let cancelled = false;
    const controller = new AbortController();

    async function bootstrapCloud() {
      setSyncStatus("syncing");
      try {
        const response = await fetch("/api/state", { cache: "no-store", signal: controller.signal });
        if (!response.ok) {
          if (!cancelled) setSyncStatus(response.status === 401 ? "offline" : "error");
          return;
        }
        const body = (await response.json()) as { state?: AppState | null };
        if (cancelled) return;
        if (body.state) {
          store.applyRemoteState(body.state, true);
          lastSyncedVersionRef.current = store.getSnapshot().updatedAt;
        } else {
          await fetch("/api/state", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(store.getSnapshot()),
            signal: controller.signal,
          });
          lastSyncedVersionRef.current = store.getSnapshot().updatedAt;
        }
        bootstrappedRef.current = true;
        if (!cancelled) {
          setSyncStatus("synced");
          setLastSyncedAt(new Date().toISOString());
        }
      } catch (error) {
        if ((error as Error).name !== "AbortError" && !cancelled) setSyncStatus("error");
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
  }, [cloudEnabled, store, syncNow]);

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

  const toggleNoise = useCallback(() => {
    setNoiseOn((prev) => {
      const next = !prev;
      if (next) noiseEngine.start();
      else noiseEngine.stop();
      return next;
    });
  }, []);

  const setNoiseVolume = useCallback((volume: number) => {
    setNoiseVolumeState(volume);
    noiseEngine.setVolume(volume);
  }, []);

  const startFocusForTask = useCallback(
    (task: Task) => {
      timerStore.bindTarget(task.id, task.subject as Subject);
      timerStore.reset();
      setView("focus");
      timerStore.toggle();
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
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:bg-brand focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:text-white"
      >
        跳到主要内容
      </a>
      {children}
      <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed bottom-20 right-4 z-[80] flex flex-col items-end gap-2 lg:bottom-6">
        {toasts.map((toast) => (
          <div key={toast.id} role="status" className="toast-item toast-enter pointer-events-auto">
            <span className="flex min-w-0 items-center gap-2.5">
              <CheckmarkFilled size={18} className="shrink-0 text-success" aria-hidden="true" />
              <span className="min-w-0 break-words">{toast.message}</span>
            </span>
            <button
              type="button"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-ink-2 hover:bg-surface-hover hover:text-ink"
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
