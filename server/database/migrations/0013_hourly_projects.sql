CREATE TABLE "project_hourly_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"hourly_amount" numeric(12, 2) NOT NULL,
	"valid_from" date NOT NULL,
	"valid_to" date,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_hourly_rates_period" CHECK ("project_hourly_rates"."valid_to" IS NULL OR "project_hourly_rates"."valid_to" >= "project_hourly_rates"."valid_from"),
	CONSTRAINT "project_hourly_rates_positive" CHECK ("project_hourly_rates"."hourly_amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "billing_increment_minutes" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "project_hourly_rates" ADD CONSTRAINT "project_hourly_rates_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_hourly_rates" ADD CONSTRAINT "project_hourly_rates_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_hourly_rates_project" ON "project_hourly_rates" USING btree ("project_id");--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_billing_increment" CHECK ("projects"."billing_increment_minutes" IN (1, 6, 15, 30));--> statement-breakpoint
ALTER TABLE "project_hourly_rates" ADD CONSTRAINT "project_hourly_rates_no_overlap" EXCLUDE USING gist ("project_id" WITH =, daterange("valid_from", "valid_to", '[]') WITH &&);
