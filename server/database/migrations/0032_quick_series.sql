CREATE TABLE "quick_series" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"title" text NOT NULL,
	"note" text,
	"rule" jsonb NOT NULL,
	"starts_on" date NOT NULL,
	"last_on" date,
	"client_id" uuid,
	"project_id" uuid,
	"stopped_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quick_series_title" CHECK (length("quick_series"."title") between 1 and 300)
);
--> statement-breakpoint
ALTER TABLE "quick_items" DROP CONSTRAINT "quick_items_status";--> statement-breakpoint
ALTER TABLE "quick_items" ADD COLUMN "series_id" uuid;--> statement-breakpoint
ALTER TABLE "quick_items" ADD COLUMN "occurrence_on" date;--> statement-breakpoint
ALTER TABLE "quick_series" ADD CONSTRAINT "quick_series_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quick_series" ADD CONSTRAINT "quick_series_client_id_client_accounts_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quick_series" ADD CONSTRAINT "quick_series_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "quick_series_owner" ON "quick_series" USING btree ("owner_id");--> statement-breakpoint
ALTER TABLE "quick_items" ADD CONSTRAINT "quick_items_series_id_quick_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."quick_series"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "quick_items_series_open" ON "quick_items" USING btree ("series_id") WHERE "quick_items"."status" = 'open';--> statement-breakpoint
CREATE UNIQUE INDEX "quick_items_series_occurrence" ON "quick_items" USING btree ("series_id","occurrence_on");--> statement-breakpoint
ALTER TABLE "quick_items" ADD CONSTRAINT "quick_items_status" CHECK ("quick_items"."status" in ('open', 'done', 'missed'));