CREATE TABLE "project_template_automations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" uuid NOT NULL,
	"name" text NOT NULL,
	"rule" jsonb NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_template_milestones" (
	"template_id" uuid NOT NULL,
	"key" text NOT NULL,
	"title" text NOT NULL,
	"offset_days" integer,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_template_tasks" (
	"template_id" uuid NOT NULL,
	"key" text NOT NULL,
	"parent_key" text,
	"milestone_key" text,
	"title" text NOT NULL,
	"description" text,
	"priority" text DEFAULT 'normal' NOT NULL,
	"estimate_minutes" integer,
	"due_offset_days" integer,
	"role" text,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_by" text NOT NULL,
	"shared_at" timestamp with time zone,
	"shared_by" text,
	"archived_at" timestamp with time zone,
	"currency" char(3),
	"contract_type" text DEFAULT 'fixed_price' NOT NULL,
	"billing_increment_minutes" integer DEFAULT 1 NOT NULL,
	"budget_minutes" integer,
	"agreed_amount" numeric(14, 2),
	"hourly_amount" numeric(14, 2),
	"hour_bank_minutes" integer,
	"hour_bank_fee" numeric(14, 2),
	"roles" text[] DEFAULT '{}'::text[] NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_templates_increment" CHECK ("project_templates"."billing_increment_minutes" IN (1, 6, 15, 30)),
	CONSTRAINT "project_templates_values" CHECK (coalesce("project_templates"."agreed_amount", 0) >= 0 and coalesce("project_templates"."hourly_amount", 0) >= 0 and coalesce("project_templates"."hour_bank_fee", 0) >= 0 and coalesce("project_templates"."budget_minutes", 0) >= 0 and coalesce("project_templates"."hour_bank_minutes", 0) >= 0)
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "template_id" uuid;--> statement-breakpoint
ALTER TABLE "project_template_automations" ADD CONSTRAINT "project_template_automations_template_id_project_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."project_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_template_milestones" ADD CONSTRAINT "project_template_milestones_template_id_project_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."project_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_template_tasks" ADD CONSTRAINT "project_template_tasks_template_id_project_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."project_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_templates" ADD CONSTRAINT "project_templates_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_templates" ADD CONSTRAINT "project_templates_shared_by_user_id_fk" FOREIGN KEY ("shared_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_template_milestones_key" ON "project_template_milestones" USING btree ("template_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "project_template_tasks_key" ON "project_template_tasks" USING btree ("template_id","key");--> statement-breakpoint
CREATE INDEX "project_templates_created_by" ON "project_templates" USING btree ("created_by");