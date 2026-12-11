-- v0.37.0 offer-to-project: what Drizzle does not express.
-- A task follows another task of the same project; deleting the one it follows only clears the link.
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_after_same_project" FOREIGN KEY ("after_task_id", "project_id") REFERENCES "tasks" ("id", "project_id") ON DELETE SET NULL ("after_task_id");--> statement-breakpoint
CREATE INDEX "tasks_after_idx" ON "tasks" ("after_task_id") WHERE "after_task_id" IS NOT NULL;--> statement-breakpoint
-- The quote's billing milestone a project payment is invoiced through (schema files cannot reference it without a cycle).
ALTER TABLE "project_payments" ADD CONSTRAINT "project_payments_quote_milestone_fk" FOREIGN KEY ("quote_milestone_id") REFERENCES "quote_milestones" ("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_tone" CHECK ("tone" IS NULL OR "tone" IN ('sky', 'sage', 'sand', 'rose', 'lilac', 'teal'));--> statement-breakpoint
ALTER TABLE "project_template_milestones" ADD CONSTRAINT "project_template_milestones_tone" CHECK ("tone" IS NULL OR "tone" IN ('sky', 'sage', 'sand', 'rose', 'lilac', 'teal'));
