CREATE TABLE "project_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"label" text NOT NULL,
	"percent" numeric(6, 3) NOT NULL,
	"moment" text NOT NULL,
	"milestone_id" uuid,
	"due_date" date,
	"status" text DEFAULT 'pending' NOT NULL,
	"ready_at" timestamp with time zone,
	"quote_milestone_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_payments_percent" CHECK ("project_payments"."percent" > 0 and "project_payments"."percent" <= 100),
	CONSTRAINT "project_payments_moment" CHECK ("project_payments"."moment" in ('on_win', 'phase_end', 'project_end', 'date')),
	CONSTRAINT "project_payments_status" CHECK ("project_payments"."status" in ('pending', 'ready') and ("project_payments"."status" = 'ready') = ("project_payments"."ready_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "project_template_payments" (
	"template_id" uuid NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"percent" numeric(6, 3) NOT NULL,
	"moment" text NOT NULL,
	"milestone_key" text,
	"offset_days" integer,
	"position" integer NOT NULL,
	CONSTRAINT "project_template_payments_percent" CHECK ("project_template_payments"."percent" > 0 and "project_template_payments"."percent" <= 100),
	CONSTRAINT "project_template_payments_moment" CHECK ("project_template_payments"."moment" in ('on_win', 'phase_end', 'project_end', 'date') and ("project_template_payments"."moment" = 'phase_end') = ("project_template_payments"."milestone_key" is not null) and ("project_template_payments"."moment" = 'date') = ("project_template_payments"."offset_days" is not null))
);
--> statement-breakpoint
ALTER TABLE "milestones" ADD COLUMN "tone" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "needs_preparation" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "after_task_id" uuid;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "lag_min_days" integer;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "lag_max_days" integer;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "parallel" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "payment_id" uuid;--> statement-breakpoint
ALTER TABLE "planned_projects" ADD COLUMN "template_id" uuid;--> statement-breakpoint
ALTER TABLE "project_template_milestones" ADD COLUMN "tone" text;--> statement-breakpoint
ALTER TABLE "project_template_tasks" ADD COLUMN "after_key" text;--> statement-breakpoint
ALTER TABLE "project_template_tasks" ADD COLUMN "lag_min_days" integer;--> statement-breakpoint
ALTER TABLE "project_template_tasks" ADD COLUMN "lag_max_days" integer;--> statement-breakpoint
ALTER TABLE "project_template_tasks" ADD COLUMN "parallel" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "project_template_tasks" ADD COLUMN "payment_key" text;--> statement-breakpoint
ALTER TABLE "project_templates" ADD COLUMN "quote_lines" jsonb;--> statement-breakpoint
ALTER TABLE "project_payments" ADD CONSTRAINT "project_payments_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_payments" ADD CONSTRAINT "project_payments_milestone_id_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."milestones"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_template_payments" ADD CONSTRAINT "project_template_payments_template_id_project_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."project_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_payments_project" ON "project_payments" USING btree ("project_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "project_template_payments_key" ON "project_template_payments" USING btree ("template_id","key");--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_payment_id_project_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."project_payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_projects" ADD CONSTRAINT "planned_projects_template_id_project_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."project_templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_lag" CHECK (coalesce("tasks"."lag_min_days", 0) >= 0 and ("tasks"."lag_max_days" is null or ("tasks"."lag_min_days" is not null and "tasks"."lag_max_days" >= "tasks"."lag_min_days")));--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_after_self" CHECK ("tasks"."after_task_id" is null or "tasks"."after_task_id" <> "tasks"."id");--> statement-breakpoint
ALTER TABLE "project_template_tasks" ADD CONSTRAINT "project_template_tasks_lag" CHECK (coalesce("project_template_tasks"."lag_min_days", 0) >= 0 and ("project_template_tasks"."lag_max_days" is null or ("project_template_tasks"."lag_min_days" is not null and "project_template_tasks"."lag_max_days" >= "project_template_tasks"."lag_min_days")));