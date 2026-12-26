CREATE TABLE "study_focus_sessions" (
	"user_id" text NOT NULL,
	"id" text NOT NULL,
	"task_id" text,
	"subject" text NOT NULL,
	"minutes" integer NOT NULL,
	"mode" text NOT NULL,
	"date" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "study_focus_sessions_user_id_id_pk" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "study_mistakes" (
	"user_id" text NOT NULL,
	"id" text NOT NULL,
	"title" text NOT NULL,
	"subject" text NOT NULL,
	"reason" text NOT NULL,
	"mastery" integer DEFAULT 0 NOT NULL,
	"source" text DEFAULT '' NOT NULL,
	"question" text DEFAULT '' NOT NULL,
	"solution" text DEFAULT '' NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"next_review_date" text NOT NULL,
	"review_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "study_mistakes_user_id_id_pk" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "study_tasks" (
	"user_id" text NOT NULL,
	"id" text NOT NULL,
	"title" text NOT NULL,
	"subject" text NOT NULL,
	"priority" text NOT NULL,
	"kind" text NOT NULL,
	"due_date" text NOT NULL,
	"estimated_pomodoros" integer DEFAULT 2 NOT NULL,
	"completed_pomodoros" integer DEFAULT 0 NOT NULL,
	"completed" boolean DEFAULT false NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "study_tasks_user_id_id_pk" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "study_user_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"profile" jsonb NOT NULL,
	"courses" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"reflections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "study_focus_sessions_user_date_idx" ON "study_focus_sessions" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "study_mistakes_user_review_idx" ON "study_mistakes" USING btree ("user_id","next_review_date");--> statement-breakpoint
CREATE INDEX "study_tasks_user_due_idx" ON "study_tasks" USING btree ("user_id","due_date");