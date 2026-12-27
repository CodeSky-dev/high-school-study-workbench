import { z } from "zod";
import { addDaysKey, isDateKey, nowIso, toDateKey } from "./date";
import {
  actionPlanSchema,
  appStateSchema,
  courseSlotSchema,
  createMistakeSchema,
  createTaskSchema,
  examProfileSchema,
  examRecordSchema,
  exportEnvelopeSchema,
  focusSessionInputSchema,
  mistakeSchema,
  pacePlanSchema,
  paceRecordSchema,
  profileSchema,
  studyPlanSchema,
  taskSchema,
  updateMistakeSchema,
  updateTaskSchema,
  type ActionPlan,
  type ActionStep,
  type AppState,
  type CreateMistakeInput,
  type CreateTaskInput,
  type DecomposeMode,
  type ExamProfile,
  type ExamRecord,
  type ExamRecordInput,
  type FocusSessionInput,
  type Mistake,
  type PacePlan,
  type PaceRecord,
  type Profile,
  type ReviewRating,
  type StudyPlan,
  type Subject,
  type Task,
  type UpdateMistakeInput,
  type UpdateTaskInput,
} from "./schemas";
import { computeNextReview } from "./logic";
import { buildWeeklyPlan, getWeekStartKey, weeklyPlanToTasks } from "./planning";
import { actionPlanToTasks } from "./decompose";
import { createEmptyState, stripDemoData } from "./defaults";

export const STORAGE_KEY = "daxue.desk.state.v1";
const CHANNEL_NAME = "daxue-desk-sync";

function compactObject<T extends object>(value: T): { [K in keyof T]: NonNullable<T[K]> } {
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined) result[key] = entry;
  }
  return result as { [K in keyof T]: NonNullable<T[K]> };
}

const dateKeySchema = z.string().refine(isDateKey, "日期格式必须为有效的 YYYY-MM-DD");

/** Compare two ISO timestamps numerically so offsets and fractional seconds are handled correctly. */
export function isNewerIso(incoming: string, current: string): boolean {
  const incomingTime = Date.parse(incoming);
  const currentTime = Date.parse(current);
  if (Number.isFinite(incomingTime) && Number.isFinite(currentTime)) {
    return incomingTime > currentTime;
  }
  return incoming > current;
}

/** Guarantee locally committed timestamps advance even when the system clock is adjusted backwards. */
function nextUpdatedAt(previous: string): string {
  const previousTime = Date.parse(previous);
  const now = Date.now();
  const monotonic = Number.isFinite(previousTime) ? Math.max(now, previousTime + 1) : now;
  return new Date(monotonic).toISOString();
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
  serverSnapshot?: AppState;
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
    const initial = options.initialState ? appStateSchema.parse(options.initialState) : this.loadInitial();
    this.state = stripDemoData(initial).state;
    this.serverSnapshot = options.serverSnapshot
      ? appStateSchema.parse(options.serverSnapshot)
      : this.state;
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
        if (parsed.success) {
          const cleaned = stripDemoData(parsed.data);
          if (cleaned.removed) this.persist(cleaned.state);
          return cleaned.state;
        }
      } catch {
        // Fall through to a clean empty state when local data is corrupted.
      }
    }
    const fresh = createEmptyState(new Date());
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

  private commit(
    updater: (prev: AppState, timestamp: string) => AppState,
    broadcast = true,
    updatedAt?: string,
  ): AppState {
    const timestamp = updatedAt ?? nextUpdatedAt(this.state.updatedAt);
    const next = appStateSchema.parse({
      ...updater(this.state, timestamp),
      updatedAt: timestamp,
    });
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
        // A lagging tab may write an older snapshot to shared storage; never let
        // it roll back state that was already updated in this tab.
        if (parsed.success && isNewerIso(parsed.data.updatedAt, this.state.updatedAt)) {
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
      if (parsed.success && isNewerIso(parsed.data.updatedAt, this.state.updatedAt)) {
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
    let task!: AppState["tasks"][number];
    this.commit((prev, timestamp) => {
      task = {
        ...parsed,
        id: createId("task"),
        completed: false,
        completedPomodoros: 0,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      return { ...prev, tasks: [task, ...prev.tasks] };
    });
    return task;
  }

  updateTask(id: string, patch: UpdateTaskInput): void {
    const parsed = compactObject(updateTaskSchema.parse(patch));
    this.commit((prev, timestamp) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === id ? { ...task, ...parsed, updatedAt: timestamp } : task,
      ),
    }));
  }

  toggleTask(id: string): void {
    this.commit((prev, timestamp) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === id
          ? {
              ...task,
              completed: !task.completed,
              completedPomodoros: !task.completed
                ? Math.max(task.completedPomodoros, task.estimatedPomodoros)
                : task.completedPomodoros,
              updatedAt: timestamp,
            }
          : task,
      ),
    }));
  }

  deleteTask(id: string): void {
    this.commit((prev) => ({ ...prev, tasks: prev.tasks.filter((task) => task.id !== id) }));
  }

  /** Restore an exact task snapshot (preserving id, pomodoro progress and timestamps)
   * for undoing deletes, completion toggles and other accidental edits. */
  restoreTask(snapshot: Task): void {
    const parsed = taskSchema.parse(snapshot);
    this.commit((prev) => {
      const exists = prev.tasks.some((task) => task.id === parsed.id);
      return {
        ...prev,
        tasks: exists
          ? prev.tasks.map((task) => (task.id === parsed.id ? parsed : task))
          : [parsed, ...prev.tasks],
      };
    });
  }

  addMistake(input: CreateMistakeInput): AppState["mistakes"][number] {
    const parsed = createMistakeSchema.parse(input);
    let item!: AppState["mistakes"][number];
    this.commit((prev, timestamp) => {
      item = {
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
      return { ...prev, mistakes: [item, ...prev.mistakes] };
    });
    return item;
  }

  updateMistake(id: string, patch: UpdateMistakeInput): void {
    const parsed = compactObject(updateMistakeSchema.parse(patch));
    this.commit((prev, timestamp) => ({
      ...prev,
      mistakes: prev.mistakes.map((item) =>
        item.id === id ? { ...item, ...parsed, updatedAt: timestamp } : item,
      ),
    }));
  }

  reviewMistake(id: string, rating: ReviewRating, fromDate: Date = new Date()): void {
    this.commit((prev, timestamp) => ({
      ...prev,
      mistakes: prev.mistakes.map((item) => {
        if (item.id !== id) return item;
        const next = computeNextReview(item, rating, fromDate);
        return {
          ...item,
          mastery: next.mastery,
          nextReviewDate: next.nextReviewDate,
          reviewCount: next.reviewCount,
          updatedAt: timestamp,
        };
      }),
    }));
  }

  deleteMistake(id: string): void {
    this.commit((prev) => ({ ...prev, mistakes: prev.mistakes.filter((item) => item.id !== id) }));
  }

  /** Restore an exact mistake snapshot to undo a deletion or a review rating. */
  restoreMistake(snapshot: Mistake): void {
    const parsed = mistakeSchema.parse(snapshot);
    this.commit((prev) => {
      const exists = prev.mistakes.some((item) => item.id === parsed.id);
      return {
        ...prev,
        mistakes: exists
          ? prev.mistakes.map((item) => (item.id === parsed.id ? parsed : item))
          : [parsed, ...prev.mistakes],
      };
    });
  }

  logFocusSession(input: FocusSessionInput): void {
    const parsed = focusSessionInputSchema.parse(input);
    const completedAt = new Date();
    const fallbackStart = completedAt.getTime() - parsed.minutes * 60_000;
    const parsedStart = parsed.startedAt ? Date.parse(parsed.startedAt) : Number.NaN;
    // Reject malformed or future start times instead of throwing RangeError on toISOString().
    const startedMs = Number.isFinite(parsedStart) && parsedStart <= completedAt.getTime() ? parsedStart : fallbackStart;
    const startedAt = new Date(startedMs);
    this.commit((prev, timestamp) => ({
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
              updatedAt: timestamp,
            }
          : task,
      ),
    }));
  }

  commitCourses(courses: AppState["courses"]): void {
    const parsed = z.array(courseSlotSchema).max(300).parse(courses);
    this.commit((prev) => ({ ...prev, courses: parsed }));
  }

  upsertCourse(dayOfWeek: number, periodId: string, title: string): void {
    const validDay = z.number().int().min(1).max(7).parse(dayOfWeek);
    const validPeriod = z.string().min(1).max(16).parse(periodId);
    const trimmed = title.trim().slice(0, 20);
    this.commit((prev) => ({
      ...prev,
      courses: trimmed
        ? [
            ...prev.courses.filter((c) => !(c.dayOfWeek === validDay && c.periodId === validPeriod)),
            { id: `course-${validDay}-${validPeriod}`, dayOfWeek: validDay, periodId: validPeriod, title: trimmed },
          ]
        : prev.courses.filter((c) => !(c.dayOfWeek === validDay && c.periodId === validPeriod)),
    }));
  }

  updateProfile(patch: Partial<Profile>): void {
    const parsed = compactObject(profileSchema.partial().strict().parse(patch));
    this.commit((prev) => ({ ...prev, profile: { ...prev.profile, ...parsed } }));
  }

  saveReflection(date: string, content: string): void {
    const key = dateKeySchema.parse(date);
    const trimmed = content.trim().slice(0, 500);
    this.commit((prev) => ({
      ...prev,
      reflections: [
        ...prev.reflections
          .filter((r) => r.date !== key)
          .concat(trimmed ? [{ date: key, content: trimmed }] : [])
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, 366),
      ],
    }));
  }

  applyWeeklyPlan(input: StudyPlan, fromDate: Date = new Date()): number {
    const plan = studyPlanSchema.parse({
      ...input,
      lastAppliedWeek: getWeekStartKey(fromDate),
      updatedAt: nowIso(),
    });
    const weekly = buildWeeklyPlan(plan, this.state.profile.examDate, fromDate);
    const drafts = weeklyPlanToTasks(plan, weekly, this.state.profile.examName);
    const prefix = `week-plan-${weekly.weekStart}-`;
    let createdCount = 0;
    this.commit((prev, timestamp) => {
      const previous = new Map(prev.tasks.filter((task) => task.id.startsWith(prefix)).map((task) => [task.id, task]));
      const generated = drafts.map((draft) => {
        const existing = previous.get(draft.id);
        if (existing) {
          return { ...existing, ...draft, completedPomodoros: Math.min(existing.completedPomodoros, draft.estimatedPomodoros), updatedAt: timestamp };
        }
        createdCount += 1;
        return { ...draft, completed: false, completedPomodoros: 0, createdAt: timestamp, updatedAt: timestamp };
      });
      return {
        ...prev,
        studyPlan: plan,
        tasks: [...generated, ...prev.tasks.filter((task) => !task.id.startsWith(prefix))],
      };
    });
    return createdCount;
  }

  addActionPlan(input: {
    title: string;
    subject: Subject;
    mode: DecomposeMode;
    budgetMinutes: number;
    dueDate: string;
    steps: Array<Omit<ActionStep, "id" | "done">>;
  }): ActionPlan {
    const title = input.title.trim().slice(0, 120);
    const candidate = actionPlanSchema.parse({
      id: createId("plan"),
      title,
      subject: input.subject,
      mode: input.mode,
      budgetMinutes: Math.max(10, Math.min(240, Math.round(input.budgetMinutes))),
      dueDate: input.dueDate,
      steps: input.steps.slice(0, 10).map((step) => ({
        ...step,
        id: createId("step"),
        done: false,
      })),
      taskIds: [],
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
    this.commit((prev) => ({ ...prev, actionPlans: [candidate, ...prev.actionPlans].slice(0, 60) }));
    return candidate;
  }

  deleteActionPlan(id: string): void {
    this.commit((prev) => ({ ...prev, actionPlans: prev.actionPlans.filter((plan) => plan.id !== id) }));
  }

  /** Restore an exact action plan snapshot for undoing deletion or step changes. */
  restoreActionPlan(snapshot: ActionPlan): void {
    const parsed = actionPlanSchema.parse(snapshot);
    this.commit((prev) => {
      const exists = prev.actionPlans.some((plan) => plan.id === parsed.id);
      return {
        ...prev,
        actionPlans: exists
          ? prev.actionPlans.map((plan) => (plan.id === parsed.id ? parsed : plan))
          : [parsed, ...prev.actionPlans].slice(0, 60),
      };
    });
  }

  toggleActionPlanStep(planId: string, stepId: string): ActionStep | undefined {
    let updated: ActionStep | undefined;
    this.commit((prev, timestamp) => ({
      ...prev,
      actionPlans: prev.actionPlans.map((plan) => {
        if (plan.id !== planId) return plan;
        return {
          ...plan,
          updatedAt: timestamp,
          steps: plan.steps.map((step) => {
            if (step.id !== stepId) return step;
            updated = { ...step, done: !step.done };
            return updated;
          }),
        };
      }),
    }));
    return updated;
  }

  /** Create or update linked tasks from a plan without duplicating or wiping progress. */
  applyActionPlanToTasks(planId: string, fromDate: Date = new Date()): number {
    const plan = this.state.actionPlans.find((item) => item.id === planId);
    if (!plan) return 0;
    const todayKey = toDateKey(fromDate);
    const drafts = actionPlanToTasks(plan, todayKey);
    let createdCount = 0;
    this.commit((prev, timestamp) => {
      const byId = new Map(prev.tasks.map((task) => [task.id, task]));
      const generated: Task[] = drafts.map((draft, index) => {
        const stepDone = plan.steps[index]?.done === true;
        const existing = byId.get(draft.id);
        if (existing) {
          return {
            ...existing,
            ...draft,
            completed: existing.completed || stepDone,
            updatedAt: timestamp,
          };
        }
        createdCount += 1;
        return {
          ...draft,
          completed: stepDone,
          completedPomodoros: stepDone ? draft.estimatedPomodoros : 0,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
      });
      const generatedIds = new Set(generated.map((task) => task.id));
      return {
        ...prev,
        tasks: [...generated, ...prev.tasks.filter((task) => !generatedIds.has(task.id))],
        actionPlans: prev.actionPlans.map((item) =>
          item.id === planId
            ? { ...item, taskIds: drafts.map((draft) => draft.id), updatedAt: timestamp }
            : item,
        ),
      };
    });
    return createdCount;
  }

  savePacePlan(input: Omit<PacePlan, "id" | "createdAt" | "updatedAt"> & { id?: string }): PacePlan {
    const existing = input.id ? this.state.pacePlans.find((plan) => plan.id === input.id) : undefined;
    const candidate = pacePlanSchema.parse({
      ...input,
      id: existing?.id ?? createId("pace"),
      createdAt: existing?.createdAt ?? nowIso(),
      updatedAt: nowIso(),
    });
    this.commit((prev) => {
      const exists = prev.pacePlans.some((plan) => plan.id === candidate.id);
      return {
        ...prev,
        pacePlans: exists
          ? prev.pacePlans.map((plan) => (plan.id === candidate.id ? candidate : plan))
          : [candidate, ...prev.pacePlans].slice(0, 40),
      };
    });
    return candidate;
  }

  deletePacePlan(id: string): void {
    this.commit((prev) => ({ ...prev, pacePlans: prev.pacePlans.filter((plan) => plan.id !== id) }));
  }

  restorePacePlan(snapshot: PacePlan): void {
    const parsed = pacePlanSchema.parse(snapshot);
    this.commit((prev) => {
      if (prev.pacePlans.some((plan) => plan.id === parsed.id)) return prev;
      return { ...prev, pacePlans: [parsed, ...prev.pacePlans].slice(0, 40) };
    });
  }

  addPaceRecord(input: Omit<PaceRecord, "id" | "date" | "createdAt"> & { date?: string }): PaceRecord {
    const record = paceRecordSchema.parse({
      ...input,
      id: createId("pace-rec"),
      date: input.date ?? toDateKey(new Date()),
      createdAt: nowIso(),
    });
    this.commit((prev) => ({ ...prev, paceRecords: [record, ...prev.paceRecords].slice(0, 100) }));
    return record;
  }

  saveExamProfile(input: Omit<ExamProfile, "updatedAt">): ExamProfile {
    const profile = examProfileSchema.parse({ ...input, updatedAt: nowIso() });
    this.commit((prev) => ({ ...prev, examProfile: profile }));
    return profile;
  }

  addExamRecord(input: ExamRecordInput): ExamRecord {
    let created!: ExamRecord;
    this.commit((prev, timestamp) => {
      created = examRecordSchema.parse({
        ...input,
        id: input.id ?? createId("exam"),
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      return { ...prev, examRecords: [created, ...prev.examRecords].slice(0, 120) };
    });
    return created;
  }

  updateExamRecord(id: string, input: ExamRecordInput): ExamRecord {
    const existing = this.state.examRecords.find((item) => item.id === id);
    if (!existing) throw new Error("未找到该考试记录，可能已被删除");
    let updated!: ExamRecord;
    this.commit((prev, timestamp) => {
      updated = examRecordSchema.parse({
        ...input,
        id,
        createdAt: existing.createdAt,
        updatedAt: timestamp,
      });
      return {
        ...prev,
        examRecords: prev.examRecords.map((item) => (item.id === id ? updated : item)),
      };
    });
    return updated;
  }

  deleteExamRecord(id: string): void {
    this.commit((prev) => ({
      ...prev,
      examRecords: prev.examRecords.filter((item) => item.id !== id),
    }));
  }

  /** Restore an exact exam snapshot for undoing deletion or overwriting edits. */
  restoreExamRecord(snapshot: ExamRecord): void {
    const parsed = examRecordSchema.parse(snapshot);
    this.commit((prev) => {
      const exists = prev.examRecords.some((item) => item.id === parsed.id);
      return {
        ...prev,
        examRecords: exists
          ? prev.examRecords.map((item) => (item.id === parsed.id ? parsed : item))
          : [parsed, ...prev.examRecords].slice(0, 120),
      };
    });
  }

  replaceExamRecords(records: ExamRecord[]): void {
    const parsed = z.array(examRecordSchema).max(120).parse(records);
    this.commit((prev) => ({ ...prev, examRecords: parsed }));
  }

  /** Atomically restore exam profile + records (used by demo load/clear undo). */
  restoreExamWorkspace(snapshot: { examProfile: ExamProfile | null; examRecords: ExamRecord[] }): void {
    const examProfile = snapshot.examProfile ? examProfileSchema.parse(snapshot.examProfile) : null;
    const examRecords = z.array(examRecordSchema).max(120).parse(snapshot.examRecords);
    this.commit((prev) => ({ ...prev, examProfile, examRecords }));
  }

  clearDemoExamRecords(): void {
    this.commit((prev) => ({
      ...prev,
      examRecords: prev.examRecords.filter((item) => !item.isDemo),
    }));
  }

  /** Add or edit an action item on an exam (auto-generates stable action ids). */
  upsertExamActionItem(examId: string, item: { id?: string; text: string; subject?: Subject | null }): ExamRecord {
    const existing = this.state.examRecords.find((record) => record.id === examId);
    if (!existing) throw new Error("未找到该考试记录");
    const text = item.text.trim().slice(0, 120);
    if (!text) throw new Error("请输入改进行动内容");
    const nextActions = item.id && existing.nextActions.some((action) => action.id === item.id)
      ? existing.nextActions.map((action) =>
          action.id === item.id
            ? { ...action, text, subject: item.subject === undefined ? action.subject : item.subject }
            : action,
        )
      : [
          ...existing.nextActions,
          {
            id: item.id ?? createId("act"),
            text,
            done: false,
            subject: item.subject ?? null,
            taskId: null,
          },
        ].slice(0, 8);
    return this.updateExamRecord(examId, {
      name: existing.name,
      date: existing.date,
      type: existing.type,
      scope: existing.scope,
      maxTotalScore: existing.maxTotalScore,
      scores: existing.scores,
      gradeRank: existing.gradeRank,
      gradeParticipants: existing.gradeParticipants,
      classRank: existing.classRank,
      classParticipants: existing.classParticipants,
      cityRank: existing.cityRank,
      reflection: existing.reflection,
      nextActions,
      isDemo: existing.isDemo,
    });
  }

  deleteExamActionItem(examId: string, actionId: string): void {
    const existing = this.state.examRecords.find((record) => record.id === examId);
    if (!existing) return;
    this.updateExamRecord(examId, {
      name: existing.name,
      date: existing.date,
      type: existing.type,
      scope: existing.scope,
      maxTotalScore: existing.maxTotalScore,
      scores: existing.scores,
      gradeRank: existing.gradeRank,
      gradeParticipants: existing.gradeParticipants,
      classRank: existing.classRank,
      classParticipants: existing.classParticipants,
      cityRank: existing.cityRank,
      reflection: existing.reflection,
      nextActions: existing.nextActions.filter((action) => action.id !== actionId),
      isDemo: existing.isDemo,
    });
  }

  toggleExamActionItem(examId: string, actionId: string): void {
    const existing = this.state.examRecords.find((record) => record.id === examId);
    if (!existing) return;
    this.commit((prev, timestamp) => ({
      ...prev,
      examRecords: prev.examRecords.map((record) => {
        if (record.id !== examId) return record;
        return {
          ...record,
          updatedAt: timestamp,
          nextActions: record.nextActions.map((action) =>
            action.id === actionId ? { ...action, done: !action.done } : action,
          ),
        };
      }),
    }));
  }

  /** Idempotently convert an exam action item into a study task, keeping taskId linked. */
  createTaskForExamAction(examId: string, actionId: string, fromDate: Date = new Date()): Task | null {
    const exam = this.state.examRecords.find((record) => record.id === examId);
    const action = exam?.nextActions.find((item) => item.id === actionId);
    if (!exam || !action) return null;
    if (action.taskId) {
      const linked = this.state.tasks.find((task) => task.id === action.taskId);
      if (linked) return linked;
    }
    const deterministicId = `exam-act-${action.id}`.slice(0, 80);
    const existingById = this.state.tasks.find((task) => task.id === deterministicId);

    let resultTask: Task | null = existingById ?? null;
    this.commit((prev, timestamp) => {
      let nextTasks = prev.tasks;
      if (!existingById) {
        const weakest = [...exam.scores].sort((a, b) => a.score / a.maxScore - b.score / b.maxScore)[0];
        const subject: Subject = action.subject ?? weakest?.subject ?? "数学";
        resultTask = taskSchema.parse({
          id: deterministicId,
          title: action.text.slice(0, 120),
          subject,
          priority: "high",
          kind: "review",
          dueDate: addDaysKey(toDateKey(fromDate), 3),
          estimatedPomodoros: 4,
          completedPomodoros: 0,
          completed: false,
          notes: `来自考试复盘「${exam.name}」（${exam.date}）`.slice(0, 500),
          createdAt: timestamp,
          updatedAt: timestamp,
        });
        nextTasks = [resultTask as Task, ...prev.tasks];
      }
      return {
        ...prev,
        tasks: nextTasks,
        examRecords: prev.examRecords.map((record) =>
          record.id !== examId
            ? record
            : {
                ...record,
                updatedAt: timestamp,
                nextActions: record.nextActions.map((item) =>
                  item.id === actionId && resultTask ? { ...item, taskId: resultTask.id } : item,
                ),
              },
        ),
      };
    });
    return resultTask;
  }

  applyRemoteState(incoming: AppState, force = false): boolean {
    const parsed = stripDemoData(appStateSchema.parse(incoming)).state;
    if (!force && !isNewerIso(parsed.updatedAt, this.state.updatedAt)) return false;
    this.commit(() => parsed, false, parsed.updatedAt);
    return true;
  }

  replaceState(next: AppState): void {
    const parsed = stripDemoData(appStateSchema.parse(next)).state;
    this.commit(() => parsed);
  }

  clearAll(): void {
    this.replaceState({ ...createEmptyState(), profile: this.state.profile });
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
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new Error("备份文件格式不正确，请选择由笃学导出的 JSON 文件");
    }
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
    throw new Error("备份文件格式不正确，请选择由笃学导出的 JSON 文件");
  }
}

export function getTomorrowKey(from: Date = new Date()): string {
  return addDaysKey(toDateKey(from), 1);
}

export function isSubject(value: string): value is Subject {
  return ["语文", "数学", "英语", "物理", "化学", "生物", "政治", "历史", "地理"].includes(value);
}
