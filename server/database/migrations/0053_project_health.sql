CREATE TABLE "project_health" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"level" text NOT NULL,
	"signals" jsonb NOT NULL,
	"since" timestamp with time zone NOT NULL,
	"evaluated_at" timestamp with time zone NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "project_health_level" CHECK ("project_health"."level" in ('on_track', 'at_risk', 'off_track', 'not_evaluable'))
);
--> statement-breakpoint
CREATE TABLE "project_health_acks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"signal" text NOT NULL,
	"reason" text NOT NULL,
	"until" date NOT NULL,
	"level_at" text NOT NULL,
	"items_at" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"ended_by" text,
	"end_reason" text,
	CONSTRAINT "project_health_acks_ended" CHECK (("project_health_acks"."ended_at" is null) = ("project_health_acks"."end_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "project_health_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"from" text,
	"to" text NOT NULL,
	"signals" jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "instance_settings" ADD COLUMN "health_thresholds" jsonb DEFAULT '{"budgetMarginPoints":15,"dueSoonDays":7,"dueSoonPendingPercent":20,"inactiveDays":14,"requestWorkdays":3,"blockedWorkdays":5}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "instance_settings" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "status_changed_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
-- Existing tasks: the best known instant of their last status change is their last edit (project-health spec).
UPDATE "tasks" SET "status_changed_at" = "updated_at";--> statement-breakpoint
ALTER TABLE "project_health" ADD CONSTRAINT "project_health_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_health_acks" ADD CONSTRAINT "project_health_acks_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_health_acks" ADD CONSTRAINT "project_health_acks_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_health_acks" ADD CONSTRAINT "project_health_acks_ended_by_user_id_fk" FOREIGN KEY ("ended_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_health_changes" ADD CONSTRAINT "project_health_changes_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_health_acks_active" ON "project_health_acks" USING btree ("project_id","signal") WHERE ended_at is null;--> statement-breakpoint
CREATE INDEX "project_health_changes_project" ON "project_health_changes" USING btree ("project_id","at");