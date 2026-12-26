import { eq } from "drizzle-orm";
import {
  appStateSchema,
  subjectSchema,
  type AppState,
  type Priority,
  type Task,
  type TaskKind,
} from "@study/core";
import { getDb } from "@/db/client";
import { focusSessionsTable, mistakesTable, tasksTable, userProfilesTable } from "@/db/schema";

export async function loadUserState(userId: string): Promise<AppState | null> {
  const db = getDb();
  const [taskRows, mistakeRows, sessionRows, profileRows] = await Promise.all([
    db.select().from(tasksTable).where(eq(tasksTable.userId, userId)),
    db.select().from(mistakesTable).where(eq(mistakesTable.userId, userId)),
    db.select().from(focusSessionsTable).where(eq(focusSessionsTable.userId, userId)),
    db.select().from(userProfilesTable).where(eq(userProfilesTable.userId, userId)),
  ]);

  const profileRow = profileRows[0];
  if (!profileRow) return null;

  const state: AppState = {
    version: 1,
    profile: profileRow.profile,
    tasks: taskRows.map((row) => ({
      id: row.id,
      title: row.title,
      subject: subjectSchema.parse(row.subject),
      priority: row.priority as Priority,
      kind: row.kind as TaskKind,
      dueDate: row.dueDate,
      estimatedPomodoros: row.estimatedPomodoros,
      completedPomodoros: row.completedPomodoros,
      completed: row.completed,
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    })),
    mistakes: mistakeRows.map((row) => ({
      id: row.id,
      title: row.title,
      subject: subjectSchema.parse(row.subject),
      reason: row.reason as AppState["mistakes"][number]["reason"],
      mastery: row.mastery,
      source: row.source,
      question: row.question,
      solution: row.solution,
      tags: row.tags,
      nextReviewDate: row.nextReviewDate,
      reviewCount: row.reviewCount,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    })),
    courses: profileRow.courses,
    sessions: sessionRows.map((row) => ({
      id: row.id,
      taskId: row.taskId,
      subject: subjectSchema.parse(row.subject),
      minutes: row.minutes,
      mode: row.mode as AppState["sessions"][number]["mode"],
      date: row.date,
      startedAt: row.startedAt.toISOString(),
      completedAt: row.completedAt.toISOString(),
    })),
    reflections: profileRow.reflections,
    studyPlan: profileRow.studyPlan ?? null,
    updatedAt: profileRow.updatedAt.toISOString(),
  };

  const parsed = appStateSchema.safeParse(state);
  return parsed.success ? parsed.data : null;
}

export async function saveUserState(userId: string, input: AppState): Promise<AppState> {
  const state = appStateSchema.parse(input);
  const db = getDb();
  const updatedAt = new Date(state.updatedAt);

  await db.transaction(async (tx) => {
    await Promise.all([
      tx.delete(tasksTable).where(eq(tasksTable.userId, userId)),
      tx.delete(mistakesTable).where(eq(mistakesTable.userId, userId)),
      tx.delete(focusSessionsTable).where(eq(focusSessionsTable.userId, userId)),
    ]);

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
        updatedAt,
      })
      .onConflictDoUpdate({
        target: userProfilesTable.userId,
        set: {
          profile: state.profile,
          courses: state.courses,
          reflections: state.reflections,
          studyPlan: state.studyPlan,
          updatedAt,
        },
      });
  });

  return state;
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
