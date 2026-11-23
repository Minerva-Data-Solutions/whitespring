CREATE TABLE "hour_bank_terms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"valid_from" char(7) NOT NULL,
	"included_minutes" integer NOT NULL,
	"monthly_fee" numeric(14, 2) NOT NULL,
	"reason" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hour_bank_terms_project_month" UNIQUE("project_id","valid_from"),
	CONSTRAINT "hour_bank_terms_month" CHECK ("hour_bank_terms"."valid_from" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "hour_bank_terms_values" CHECK ("hour_bank_terms"."included_minutes" >= 0 and "hour_bank_terms"."monthly_fee" >= 0)
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "hour_bank_end_month" char(7);--> statement-breakpoint
ALTER TABLE "month_close_lines" ADD COLUMN "bank" jsonb;--> statement-breakpoint
ALTER TABLE "hour_bank_terms" ADD CONSTRAINT "hour_bank_terms_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hour_bank_terms" ADD CONSTRAINT "hour_bank_terms_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;