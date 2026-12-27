import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type {
  ActionPlan,
  CourseSlot,
  ExamProfile,
  ExamRecord,
  PacePlan,
  PaceRecord,
  Profile,
  Reflection,
  StudyPlan,
} from "@study/core";

export const tasksTable = pgTable(
  "study_tasks",
  {
    userId: text("user_id").notNull(),
    id: text("id").notNull(),
    title: text("title").notNull(),
    subject: text("subject").notNull(),
    priority: text("priority").notNull(),
    kind: text("kind").notNull(),
    dueDate: text("due_date").notNull(),
    estimatedPomodoros: integer("estimated_pomodoros").notNull().default(2),
    completedPomodoros: integer("completed_pomodoros").notNull().default(0),
    completed: boolean("completed").notNull().default(false),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("study_tasks_user_due_idx").on(table.userId, table.dueDate),
  ],
);

export const mistakesTable = pgTable(
  "study_mistakes",
  {
    userId: text("user_id").notNull(),
    id: text("id").notNull(),
    title: text("title").notNull(),
    subject: text("subject").notNull(),
    reason: text("reason").notNull(),
    mastery: integer("mastery").notNull().default(0),
    source: text("source").notNull().default(""),
    question: text("question").notNull().default(""),
    solution: text("solution").notNull().default(""),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    nextReviewDate: text("next_review_date").notNull(),
    reviewCount: integer("review_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("study_mistakes_user_review_idx").on(table.userId, table.nextReviewDate),
  ],
);

export const focusSessionsTable = pgTable(
  "study_focus_sessions",
  {
    userId: text("user_id").notNull(),
    id: text("id").notNull(),
    taskId: text("task_id"),
    subject: text("subject").notNull(),
    minutes: integer("minutes").notNull(),
    mode: text("mode").notNull(),
    date: text("date").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("study_focus_sessions_user_date_idx").on(table.userId, table.date),
  ],
);

export const userProfilesTable = pgTable("study_user_profiles", {
  userId: text("user_id").primaryKey(),
  profile: jsonb("profile").$type<Profile>().notNull(),
  courses: jsonb("courses").$type<CourseSlot[]>().notNull().default([]),
  reflections: jsonb("reflections").$type<Reflection[]>().notNull().default([]),
  studyPlan: jsonb("study_plan").$type<StudyPlan | null>(),
  actionPlans: jsonb("action_plans").$type<ActionPlan[]>().notNull().default([]),
  pacePlans: jsonb("pace_plans").$type<PacePlan[]>().notNull().default([]),
  paceRecords: jsonb("pace_records").$type<PaceRecord[]>().notNull().default([]),
  examProfile: jsonb("exam_profile").$type<ExamProfile | null>(),
  examRecords: jsonb("exam_records").$type<ExamRecord[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});
