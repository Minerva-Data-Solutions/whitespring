-- block-editor 02: descriptions written before v0.12.0 keep rendering as before (`plain`: a single newline is a line
-- break); new rows default to `markdown`. No text is rewritten.
ALTER TABLE "projects" ADD COLUMN "description_format" text DEFAULT 'plain' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "description_format" SET DEFAULT 'markdown';--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_description_format_check" CHECK ("description_format" in ('plain', 'markdown'));--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "description_format" text DEFAULT 'plain' NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "description_format" SET DEFAULT 'markdown';--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_description_format_check" CHECK ("description_format" in ('plain', 'markdown'));
