import { asc, desc, eq } from "drizzle-orm";
import {
  actionPlanSchema,
  appStateSchema,
  courseSlotSchema,
  createEmptyState,
  examProfileSchema,
  examRecordSchema,
  focusSessionSchema,
  isNewerIso,
  mistakeSchema,
  nowIso,
  pacePlanSchema,
  paceRecordSchema,
  profileSchema,
  reflectionSchema,
  stripDemoData,
  studyPlanSchema,
  taskSchema,
  type AppState,
  type Task,
} from "@study/core";
import { getReadyDb } from "@/db/client";
import { focusSessionsTable, mistakesTable, tasksTable, userProfilesTable } from "@/db/schema";

function toIso(value: unknown): string {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString();
  if (typeof value === "string" && Number.isFinite(Date.parse(value))) return new Date(value).toISOString();
  return "1970-01-01T00:00:00.000Z";
}

/** Timestamp columns come back as Date objects; the shared schemas only accept ISO
 *  strings, so every row must be normalised before validation or it is dropped. */
function normalizeTaskRow<T extends { createdAt: unknown; updatedAt: unknown }>(row: T) {
  return { ...row, createdAt: toIso(row.createdAt), updatedAt: toIso(row.updatedAt) };
}

function normalizeMistakeRow<T extends { createdAt: unknown; updatedAt: unknown }>(row: T) {
  return { ...row, createdAt: toIso(row.createdAt), updatedAt: toIso(row.updatedAt) };
}

function normalizeSessionRow<T extends { startedAt: unknown; completedAt: unknown }>(row: T) {
  return { ...row, startedAt: toIso(row.startedAt), completedAt: toIso(row.completedAt) };
}

function pickValid<T>(
  items: unknown[],
  schema: { safeParse: (value: unknown) => { success: boolean; data?: T } },
  kind: string,
): T[] {
  const valid: T[] = [];
  for (const item of items) {
    const parsed = schema.safeParse(item);
    if (parsed.success && parsed.data !== undefined) valid.push(parsed.data);
  }
  if (valid.length !== items.length) {
    console.warn(`[cloud-state] skipped ${items.length - valid.length} invalid ${kind} row(s)`);
  }
  return valid;
}

/** Rebuild a schema-valid state from database rows without failing the whole
 *  account on a single legacy/corrupted row. Dropping a bad row is far better
 *  than returning 500 on every GET /api/state. */
export function sanitizeCloudState(raw: {
  profile: unknown;
  courses: unknown;
  reflections: unknown;
  studyPlan: unknown;
  actionPlans?: unknown;
  pacePlans?: unknown;
  paceRecords?: unknown;
  examProfile?: unknown;
  examRecords?: unknown;
  tasks: unknown[];
  mistakes: unknown[];
  sessions: unknown[];
  updatedAt: unknown;
}): AppState {
  const fallback = createEmptyState();
  const profileParsed = profileSchema.safeParse(raw.profile);
  if (!profileParsed.success) console.warn("[cloud-state] invalid profile row, using defaults");

  const tasks = pickValid(raw.tasks.slice(0, 1000), taskSchema, "task");
  const mistakes = pickValid(raw.mistakes.slice(0, 2000), mistakeSchema, "mistake");
  const sessions = pickValid(raw.sessions.slice(0, 5000), focusSessionSchema, "session");
  const courses = pickValid(Array.isArray(raw.courses) ? raw.courses.slice(0, 300) : [], courseSlotSchema, "course");
  const reflections = pickValid(Array.isArray(raw.reflections) ? raw.reflections.slice(0, 366) : [], reflectionSchema, "reflection");
  const studyPlan = studyPlanSchema.safeParse(raw.studyPlan ?? null);
  if (!studyPlan.success) console.warn("[cloud-state] invalid studyPlan row, ignoring it");
  const actionPlans = pickValid(
    Array.isArray(raw.actionPlans) ? raw.actionPlans.slice(0, 60) : [],
    actionPlanSchema,
    "actionPlan",
  );
  const pacePlans = pickValid(
    Array.isArray(raw.pacePlans) ? raw.pacePlans.slice(0, 40) : [],
    pacePlanSchema,
    "pacePlan",
  );
  const paceRecords = pickValid(
    Array.isArray(raw.paceRecords) ? raw.paceRecords.slice(0, 100) : [],
    paceRecordSchema,
    "paceRecord",
  );
  const examProfileParsed = examProfileSchema.safeParse(raw.examProfile ?? null);
  if (!examProfileParsed.success) console.warn("[cloud-state] invalid examProfile row, ignoring it");
  const examRecords = pickValid(
    Array.isArray(raw.examRecords) ? raw.examRecords.slice(0, 120) : [],
    examRecordSchema,
    "examRecord",
  );

  return appStateSchema.parse({
    version: 1,
    profile: profileParsed.success ? profileParsed.data : fallback.profile,
    tasks,
    mistakes,
    courses,
    sessions,
    reflections,
    studyPlan: studyPlan.success ? studyPlan.data : null,
    actionPlans,
    pacePlans,
    paceRecords,
    examProfile: examProfileParsed.success ? examProfileParsed.data : null,
    examRecords,
    updatedAt: toIso(raw.updatedAt),
  });
}

async function cleanLoadedState(userId: string, state: AppState): Promise<AppState> {
  const { state: cleaned, removed } = stripDemoData(state);
  if (removed) {
    // One-time migration: persist the cleaned snapshot so demo rows are removed
    // from the cloud database as well, without bumping the LWW timestamp.
    await saveUserState(userId, cleaned);
  }
  return cleaned;
}

export async function loadUserState(userId: string): Promise<AppState | null> {
  const db = await getReadyDb();
  const [taskRows, mistakeRows, sessionRows, profileRows] = await Promise.all([
    db.select().from(tasksTable).where(eq(tasksTable.userId, userId)).orderBy(desc(tasksTable.createdAt), asc(tasksTable.id)),
    db.select().from(mistakesTable).where(eq(mistakesTable.userId, userId)).orderBy(desc(mistakesTable.createdAt), asc(mistakesTable.id)),
    db.select().from(focusSessionsTable).where(eq(focusSessionsTable.userId, userId)).orderBy(asc(focusSessionsTable.completedAt), asc(focusSessionsTable.id)),
    db.select().from(userProfilesTable).where(eq(userProfilesTable.userId, userId)),
  ]);

  const profileRow = profileRows[0];
  if (!profileRow) {
    // A partially migrated account may own tasks/mistakes without a profile row.
    // Rebuild a valid state from those rows instead of reporting an empty cloud.
    const hasRows = taskRows.length > 0 || mistakeRows.length > 0 || sessionRows.length > 0;
    if (!hasRows) return null;
    const latest = [
      ...taskRows.map((r) => r.updatedAt),
      ...mistakeRows.map((r) => r.updatedAt),
      ...sessionRows.map((r) => r.completedAt),
    ].sort((a, b) => b.getTime() - a.getTime())[0];
    console.warn("[cloud-state] profile row missing for user with task data, rebuilding from child rows");
    return cleanLoadedState(userId, sanitizeCloudState({
      profile: null,
      courses: [],
      reflections: [],
      studyPlan: null,
      tasks: taskRows.map(normalizeTaskRow),
      mistakes: mistakeRows.map(normalizeMistakeRow),
      sessions: sessionRows.map(normalizeSessionRow),
      updatedAt: latest ?? new Date(0),
    }));
  }

  return cleanLoadedState(userId, sanitizeCloudState({
    profile: profileRow.profile,
    courses: profileRow.courses,
    reflections: profileRow.reflections,
    studyPlan: profileRow.studyPlan,
    actionPlans: profileRow.actionPlans ?? [],
    pacePlans: profileRow.pacePlans ?? [],
    paceRecords: profileRow.paceRecords ?? [],
    examProfile: profileRow.examProfile ?? null,
    examRecords: profileRow.examRecords ?? [],
    tasks: taskRows.map(normalizeTaskRow),
    mistakes: mistakeRows.map(normalizeMistakeRow),
    sessions: sessionRows.map(normalizeSessionRow),
    updatedAt: toIso(profileRow.updatedAt),
  }));
}

export async function saveUserState(userId: string, input: AppState): Promise<AppState> {
  const state = stripDemoData(appStateSchema.parse(input)).state;
  const db = await getReadyDb();
  const updatedAt = new Date(state.updatedAt);

  let conflict = false;
  await db.transaction(async (tx) => {
    // Ensure the profile row exists before locking it: two concurrent first-time
    // saves would both see no row with SELECT ... FOR UPDATE and race. INSERT ON
    // CONFLICT DO NOTHING blocks on the other transaction's uncommitted row, then
    // the subsequent FOR UPDATE reads the committed winner under READ COMMITTED.
    // This avoids advisory locks, which some pooled Postgres setups restrict.
    await tx
      .insert(userProfilesTable)
      .values({
        userId,
        profile: state.profile,
        courses: [],
        reflections: [],
        updatedAt: new Date(0),
      })
      .onConflictDoNothing();

    const [existing] = await tx
      .select({ updatedAt: userProfilesTable.updatedAt })
      .from(userProfilesTable)
      .where(eq(userProfilesTable.userId, userId))
      .limit(1)
      .for("update");
    // Last-write-wins: never replace a newer cloud snapshot with an older device's state.
    if (existing && isNewerIso(existing.updatedAt.toISOString(), state.updatedAt)) {
      conflict = true;
      return;
    }

    // Sequential deletes share the transaction's single connection safely.
    await tx.delete(tasksTable).where(eq(tasksTable.userId, userId));
    await tx.delete(mistakesTable).where(eq(mistakesTable.userId, userId));
    await tx.delete(focusSessionsTable).where(eq(focusSessionsTable.userId, userId));

    if (state.tasks.length > 0) {
      await tx.insert(tasksTable).values(
        state.tasks.map((t) => ({
          userId,
          id: t.id,
          title: t.title,
          subject: t.subject,
          priority: t.priority,
          kind: t.kind,
          dueDate: t.dueDate,
          estimatedPomodoros: t.estimatedPomodoros,
          completedPomodoros: t.completedPomodoros,
          completed: t.completed,
          notes: t.notes,
          createdAt: new Date(t.createdAt),
          updatedAt: new Date(t.updatedAt),
        })),
      );
    }

    if (state.mistakes.length > 0) {
      await tx.insert(mistakesTable).values(
        state.mistakes.map((m) => ({
          userId,
          id: m.id,
          title: m.title,
          subject: m.subject,
          reason: m.reason,
          mastery: m.mastery,
          source: m.source,
          question: m.question,
          solution: m.solution,
          tags: m.tags,
          nextReviewDate: m.nextReviewDate,
          reviewCount: m.reviewCount,
          createdAt: new Date(m.createdAt),
          updatedAt: new Date(m.updatedAt),
        })),
      );
    }

    if (state.sessions.length > 0) {
      await tx.insert(focusSessionsTable).values(
        state.sessions.map((s) => ({
          userId,
          id: s.id,
          taskId: s.taskId,
          subject: s.subject,
          minutes: s.minutes,
          mode: s.mode,
          date: s.date,
          startedAt: new Date(s.startedAt),
          completedAt: new Date(s.completedAt),
        })),
      );
    }

    await tx
      .insert(userProfilesTable)
      .values({
        userId,
        profile: state.profile,
        courses: state.courses,
        reflections: state.reflections,
        studyPlan: state.studyPlan,
        actionPlans: state.actionPlans,
        pacePlans: state.pacePlans,
        paceRecords: state.paceRecords,
        examProfile: state.examProfile,
        examRecords: state.examRecords,
        updatedAt,
      })
      .onConflictDoUpdate({
        target: userProfilesTable.userId,
        set: {
          profile: state.profile,
          courses: state.courses,
          reflections: state.reflections,
          studyPlan: state.studyPlan,
          actionPlans: state.actionPlans,
          pacePlans: state.pacePlans,
          paceRecords: state.paceRecords,
          examProfile: state.examProfile,
          examRecords: state.examRecords,
          updatedAt,
        },
      });
  });

  if (conflict) return (await loadUserState(userId)) ?? state;
  return state;
}

/** Advance the profile LWW version after task-only REST mutations so a stale
 *  /api/state upload cannot silently wipe those changes. */
export async function touchUserProfileUpdatedAt(userId: string, updatedAt = nowIso()): Promise<void> {
  await (await getReadyDb())
    .update(userProfilesTable)
    .set({ updatedAt: new Date(updatedAt) })
    .where(eq(userProfilesTable.userId, userId));
}

export function describeDbError(error: unknown): string {
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string") {
    return error.code;
  }
  return error instanceof Error ? error.name : "UnknownError";
}

export function taskFromRowForInsert(userId: string, task: Task) {
  return {
    userId,
    id: task.id,
    title: task.title,
    subject: task.subject,
    priority: task.priority,
    kind: task.kind,
    dueDate: task.dueDate,
    estimatedPomodoros: task.estimatedPomodoros,
    completedPomodoros: task.completedPomodoros,
    completed: task.completed,
    notes: task.notes,
    createdAt: new Date(task.createdAt),
    updatedAt: new Date(task.updatedAt),
  };
}
