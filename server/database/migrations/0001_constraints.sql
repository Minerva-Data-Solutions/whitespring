CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_no_overlap" EXCLUDE USING gist ("user_id" WITH =, tstzrange("started_at", COALESCE("ended_at", 'infinity'::timestamptz), '[)') WITH &&);
--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_milestone_same_project" FOREIGN KEY ("milestone_id", "project_id") REFERENCES "milestones" ("id", "project_id") ON DELETE SET NULL ("milestone_id");
--> statement-breakpoint
INSERT INTO "instance_settings" ("id") VALUES (1) ON CONFLICT DO NOTHING;
