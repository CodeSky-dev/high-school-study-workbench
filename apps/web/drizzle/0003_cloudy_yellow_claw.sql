ALTER TABLE "study_user_profiles" ADD COLUMN "exam_profile" jsonb;--> statement-breakpoint
ALTER TABLE "study_user_profiles" ADD COLUMN "exam_records" jsonb DEFAULT '[]'::jsonb NOT NULL;