ALTER TABLE "study_user_profiles" ADD COLUMN "action_plans" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "study_user_profiles" ADD COLUMN "pace_plans" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "study_user_profiles" ADD COLUMN "pace_records" jsonb DEFAULT '[]'::jsonb NOT NULL;