CREATE TABLE "planned_projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"status" text DEFAULT 'idea' NOT NULL,
	"estimated_amount" numeric(14, 2),
	"currency" text NOT NULL,
	"estimated_minutes" integer,
	"expected_on" date,
	"sent_on" date,
	"lost_reason" text,
	"lost_note" text,
	"project_id" uuid,
	"archived_at" timestamp with time zone,
	"created_by" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "planned_projects_status" CHECK ("planned_projects"."status" in ('idea', 'sent', 'won', 'lost')),
	CONSTRAINT "planned_projects_won" CHECK (("planned_projects"."status" = 'won') = ("planned_projects"."project_id" is not null)),
	CONSTRAINT "planned_projects_lost" CHECK ("planned_projects"."status" <> 'lost' or "planned_projects"."lost_reason" is not null),
	CONSTRAINT "planned_projects_reason" CHECK ("planned_projects"."lost_reason" is null or "planned_projects"."lost_reason" in ('price', 'timing', 'competitor', 'no_response', 'other')),
	CONSTRAINT "planned_projects_amount" CHECK ("planned_projects"."estimated_amount" is null or "planned_projects"."estimated_amount" >= 0),
	CONSTRAINT "planned_projects_minutes" CHECK ("planned_projects"."estimated_minutes" is null or "planned_projects"."estimated_minutes" >= 0),
	CONSTRAINT "planned_projects_currency" CHECK ("planned_projects"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
ALTER TABLE "planned_projects" ADD CONSTRAINT "planned_projects_client_id_client_accounts_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_projects" ADD CONSTRAINT "planned_projects_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_projects" ADD CONSTRAINT "planned_projects_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planned_projects_client" ON "planned_projects" USING btree ("client_id","status");