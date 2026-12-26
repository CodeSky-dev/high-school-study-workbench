import { addDaysKey, nowIso, toDateKey } from "./date";
import {
  appStateSchema,
  createMistakeSchema,
  createTaskSchema,
  exportEnvelopeSchema,
  focusSessionInputSchema,
  updateMistakeSchema,
  updateTaskSchema,
  type AppState,
  type CreateMistakeInput,
  type CreateTaskInput,
  type FocusSessionInput,
  type Profile,
  type ReviewRating,
  type StudyPlan,
  type Subject,
  type UpdateMistakeInput,
  type UpdateTaskInput,
} from "./schemas";
import { computeNextReview } from "./logic";
import { buildWeeklyPlan, getWeekStartKey, weeklyPlanToTasks } from "./planning";
import { createEmptyState, createSeedState } from "./seed";

export const STORAGE_KEY = "daxue.desk.state.v1";
const CHANNEL_NAME = "daxue-desk-sync";

function compactObject<T extends object>(value: T): { [K in keyof T]: NonNullable<T[K]> } {
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined) result[key] = entry;
  }
  return result as { [K in keyof T]: NonNullable<T[K]> };
}

export function createId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `${prefix}-${globalThis.crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface SyncMessage {
  type: "state";
  source: string;
  state: AppState;
}

export interface StoreOptions {
  storage?: StorageLike | null;
  channel?: BroadcastChannel | null;
  initialState?: AppState;
  persistLocal?: boolean;
}

export class StudyStore {
  private state: AppState;
  private readonly serverSnapshot: AppState;
  private readonly listeners = new Set<() => void>();
  private readonly instanceId = createId("client");
  private storage: StorageLike | null;
  private channel: BroadcastChannel | null;
  private readonly persistLocal: boolean;
  private cleanupGlobal: (() => void) | null = null;

  constructor(options: StoreOptions = {}) {
    const browserStorage = options.storage !== undefined ? options.storage : this.resolveBrowserStorage();
    this.storage = browserStorage;
    this.persistLocal = options.persistLocal ?? true;
    this.channel = options.channel ?? this.createBrowserChannel();
    this.state = options.initialState ? appStateSchema.parse(options.initialState) : this.loadInitial();
    this.serverSnapshot = options.initialState
      ? appStateSchema.parse(options.initialState)
      : createSeedState(new Date());
  }

  private resolveBrowserStorage(): StorageLike | null {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }

  private createBrowserChannel(): BroadcastChannel | null {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
    try {
      return new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
  }

  private loadInitial(): AppState {
    const raw = this.storage?.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = appStateSchema.safeParse(JSON.parse(raw));
        if (parsed.success) return parsed.data;
      } catch {
        // Fall through to clean seed state when local data is corrupted.
      }
    }
    const fresh = createSeedState(new Date());
    this.persist(fresh);
    return fresh;
  }

  private persist(state: AppState): void {
    if (!this.persistLocal || !this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota or privacy mode: in-memory state continues working.
    }
  }

  private commit(updater: (prev: AppState) => AppState, broadcast = true): AppState {
    const next = appStateSchema.parse({ ...updater(this.state), updatedAt: nowIso() });
    this.state = next;
    this.persist(next);
    if (broadcast && this.channel) {
      const message: SyncMessage = { type: "state", source: this.instanceId, state: next };
      try {
        this.channel.postMessage(message);
      } catch {
        // Ignore structured clone / closed channel errors.
      }
    }
    this.emit();
    return next;
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    if (this.listeners.size === 1) this.attachGlobalListeners();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.cleanupGlobal) {
        this.cleanupGlobal();
        this.cleanupGlobal = null;
      }
    };
  };

  private attachGlobalListeners(): void {
    if (typeof window === "undefined") return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try {
        const parsed = appStateSchema.safeParse(JSON.parse(event.newValue));
        if (parsed.success) {
          this.state = parsed.data;
          this.emit();
        }
      } catch {
        // Ignore malformed external writes.
      }
    };
    window.addEventListener("storage", onStorage);

    const onMessage = (event: MessageEvent<SyncMessage>) => {
      if (event.data?.type !== "state" || event.data.source === this.instanceId) return;
      const parsed = appStateSchema.safeParse(event.data.state);
      if (parsed.success) {
        this.state = parsed.data;
        this.persist(parsed.data);
        this.emit();
      }
    };
    this.channel?.addEventListener("message", onMessage);

    this.cleanupGlobal = () => {
      window.removeEventListener("storage", onStorage);
      this.channel?.removeEventListener("message", onMessage);
    };
  }

  getSnapshot = (): AppState => this.state;
  getServerSnapshot = (): AppState => this.serverSnapshot;

  dispose(): void {
    this.cleanupGlobal?.();
    this.cleanupGlobal = null;
    this.channel?.close();
  }

  addTask(input: CreateTaskInput): AppState["tasks"][number] {
    const parsed = createTaskSchema.parse(input);
    const timestamp = nowIso();
    const task: AppState["tasks"][number] = {
      ...parsed,
      id: createId("task"),
      completed: false,
      completedPomodoros: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.commit((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }));
    return task;
  }

  updateTask(id: string, patch: UpdateTaskInput): void {
    const parsed = compactObject(updateTaskSchema.parse(patch));
    this.commit((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === id ? { ...task, ...parsed, updatedAt: nowIso() } : task,
      ),
    }));
  }

  toggleTask(id: string): void {
    this.commit((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === id
          ? {
              ...task,
              completed: !task.completed,
              completedPomodoros: !task.completed
                ? Math.max(task.completedPomodoros, task.estimatedPomodoros)
                : task.completedPomodoros,
              updatedAt: nowIso(),
            }
          : task,
      ),
    }));
  }

  deleteTask(id: string): void {
    this.commit((prev) => ({ ...prev, tasks: prev.tasks.filter((task) => task.id !== id) }));
  }

  addMistake(input: CreateMistakeInput): AppState["mistakes"][number] {
    const parsed = createMistakeSchema.parse(input);
    const timestamp = nowIso();
    const item: AppState["mistakes"][number] = {
      title: parsed.title,
      subject: parsed.subject,
      reason: parsed.reason,
      source: parsed.source,
      question: parsed.question,
      solution: parsed.solution,
      tags: parsed.tags,
      nextReviewDate: parsed.nextReviewDate ?? toDateKey(new Date()),
      id: createId("mis"),
      mastery: 0,
      reviewCount: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.commit((prev) => ({ ...prev, mistakes: [item, ...prev.mistakes] }));
    return item;
  }

  updateMistake(id: string, patch: UpdateMistakeInput): void {
    const parsed = compactObject(updateMistakeSchema.parse(patch));
    this.commit((prev) => ({
      ...prev,
      mistakes: prev.mistakes.map((item) =>
        item.id === id ? { ...item, ...parsed, updatedAt: nowIso() } : item,
      ),
    }));
  }

  reviewMistake(id: string, rating: ReviewRating, fromDate: Date = new Date()): void {
    this.commit((prev) => ({
      ...prev,
      mistakes: prev.mistakes.map((item) => {
        if (item.id !== id) return item;
        const next = computeNextReview(item, rating, fromDate);
        return {
          ...item,
          mastery: next.mastery,
          nextReviewDate: next.nextReviewDate,
          reviewCount: next.reviewCount,
          updatedAt: nowIso(),
        };
      }),
    }));
  }

  deleteMistake(id: string): void {
    this.commit((prev) => ({ ...prev, mistakes: prev.mistakes.filter((item) => item.id !== id) }));
  }

  logFocusSession(input: FocusSessionInput): void {
    const parsed = focusSessionInputSchema.parse(input);
    const completedAt = new Date();
    const startedAt = parsed.startedAt ? new Date(parsed.startedAt) : new Date(completedAt.getTime() - parsed.minutes * 60_000);
    this.commit((prev) => ({
      ...prev,
      sessions: [
        ...prev.sessions,
        {
          id: createId("session"),
          taskId: parsed.taskId,
          subject: parsed.subject,
          minutes: parsed.minutes,
          mode: parsed.mode,
          date: toDateKey(completedAt),
          startedAt: startedAt.toISOString(),
          completedAt: completedAt.toISOString(),
        },
      ],
      tasks: prev.tasks.map((task) =>
        task.id === parsed.taskId
          ? {
              ...task,
              completedPomodoros: Math.min(100, task.completedPomodoros + 1),
              updatedAt: nowIso(),
            }
          : task,
      ),
    }));
  }

  commitCourses(courses: AppState["courses"]): void {
    this.commit((prev) => ({ ...prev, courses }));
  }

  upsertCourse(dayOfWeek: number, periodId: string, title: string): void {
    const trimmed = title.trim().slice(0, 20);
    this.commit((prev) => ({
      ...prev,
      courses: trimmed
        ? [
            ...prev.courses.filter((c) => !(c.dayOfWeek === dayOfWeek && c.periodId === periodId)),
            { id: `course-${dayOfWeek}-${periodId}`, dayOfWeek, periodId, title: trimmed },
          ]
        : prev.courses.filter((c) => !(c.dayOfWeek === dayOfWeek && c.periodId === periodId)),
    }));
  }

  updateProfile(patch: Partial<Profile>): void {
    this.commit((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
  }

  saveReflection(date: string, content: string): void {
    const trimmed = content.trim();
    this.commit((prev) => ({
      ...prev,
      reflections: [
        ...prev.reflections.filter((r) => r.date !== date),
        ...(trimmed ? [{ date, content: trimmed }] : []),
      ],
    }));
  }

  applyWeeklyPlan(input: StudyPlan, fromDate: Date = new Date()): number {
    const plan = { ...input, lastAppliedWeek: getWeekStartKey(fromDate), updatedAt: nowIso() };
    const weekly = buildWeeklyPlan(plan, this.state.profile.examDate, fromDate);
    const drafts = weeklyPlanToTasks(plan, weekly, this.state.profile.examName);
    const prefix = `week-plan-${weekly.weekStart}-`;
    const timestamp = nowIso();
    const previous = new Map(this.state.tasks.filter((task) => task.id.startsWith(prefix)).map((task) => [task.id, task]));
    const generated = drafts.map((draft) => {
      const existing = previous.get(draft.id);
      if (existing) {
        return { ...existing, ...draft, completedPomodoros: Math.min(existing.completedPomodoros, draft.estimatedPomodoros), updatedAt: timestamp };
      }
      return { ...draft, completed: false, completedPomodoros: 0, createdAt: timestamp, updatedAt: timestamp };
    });
    this.commit((prev) => ({
      ...prev,
      studyPlan: plan,
      tasks: [...generated, ...prev.tasks.filter((task) => !task.id.startsWith(prefix))],
    }));
    return generated.filter((task) => !previous.has(task.id)).length;
  }

  applyRemoteState(incoming: AppState, force = false): boolean {
    const parsed = appStateSchema.parse(incoming);
    if (!force && parsed.updatedAt <= this.state.updatedAt) return false;
    this.commit(() => parsed, false);
    return true;
  }

  replaceState(next: AppState): void {
    const parsed = appStateSchema.parse(next);
    this.commit(() => ({ ...parsed, updatedAt: nowIso() }));
  }

  resetDemo(): void {
    this.replaceState(createSeedState(new Date()));
  }

  clearAll(): void {
    this.replaceState(createEmptyState(this.state.profile));
  }

  exportJson(): string {
    const envelope = {
      app: "daxue-desk" as const,
      exportedAt: nowIso(),
      data: this.state,
    };
    return JSON.stringify(envelope, null, 2);
  }

  importJson(raw: string): void {
    const json: unknown = JSON.parse(raw);
    const parsedEnvelope = exportEnvelopeSchema.safeParse(json);
    if (parsedEnvelope.success) {
      const payload: { app: "daxue-desk"; exportedAt: string; data: AppState } = parsedEnvelope.data;
      this.replaceState(payload.data);
      return;
    }
    const direct = appStateSchema.safeParse(json);
    if (direct.success) {
      this.replaceState(direct.data);
      return;
    }
    throw new Error("文件格式不正确，请选择由笃学 Desk 导出的 JSON 备份文件");
  }
}

export function getTomorrowKey(from: Date = new Date()): string {
  return addDaysKey(toDateKey(from), 1);
}

export function isSubject(value: string): value is Subject {
  return ["语文", "数学", "英语", "物理", "化学", "生物", "政治", "历史", "地理"].includes(value);
}
