CREATE TABLE "month_close_fixed_amounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"month" char(7) NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"reason" text NOT NULL,
	"updated_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "month_close_fixed_amounts_project_month" UNIQUE("project_id","month"),
	CONSTRAINT "month_close_fixed_amounts_positive" CHECK ("month_close_fixed_amounts"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "month_close_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"close_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"description" text NOT NULL,
	"billed_seconds" bigint,
	"sessions" integer,
	"unit_amount" numeric(12, 2),
	"amount" numeric(14, 2) NOT NULL,
	"source_id" uuid,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "month_closes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"month" char(7) NOT NULL,
	"client_id" uuid NOT NULL,
	"legal_entity_id" uuid,
	"currency" char(3) NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"timezone" text NOT NULL,
	"status" text DEFAULT 'closed' NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"closed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_by" text NOT NULL,
	"sent_at" timestamp with time zone,
	"sent_by" text,
	"external_ref" text,
	"external_date" date,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "month_closes_group" UNIQUE NULLS NOT DISTINCT("month","client_id","legal_entity_id","currency"),
	CONSTRAINT "month_closes_month" CHECK ("month_closes"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
ALTER TABLE "direct_costs" ADD COLUMN "rebillable" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "month_close_fixed_amounts" ADD CONSTRAINT "month_close_fixed_amounts_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_close_fixed_amounts" ADD CONSTRAINT "month_close_fixed_amounts_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_close_lines" ADD CONSTRAINT "month_close_lines_close_id_month_closes_id_fk" FOREIGN KEY ("close_id") REFERENCES "public"."month_closes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_close_lines" ADD CONSTRAINT "month_close_lines_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_closes" ADD CONSTRAINT "month_closes_client_id_client_accounts_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_closes" ADD CONSTRAINT "month_closes_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_closes" ADD CONSTRAINT "month_closes_closed_by_user_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_closes" ADD CONSTRAINT "month_closes_sent_by_user_id_fk" FOREIGN KEY ("sent_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "month_close_lines_close" ON "month_close_lines" USING btree ("close_id");--> statement-breakpoint
CREATE INDEX "month_close_lines_project" ON "month_close_lines" USING btree ("project_id");