CREATE TABLE "quick_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"title" text NOT NULL,
	"note" text,
	"day" date,
	"planned_on" date,
	"position" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"done_on" date,
	"done_at" timestamp with time zone,
	"client_id" uuid,
	"project_id" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quick_items_status" CHECK ("quick_items"."status" in ('open', 'done')),
	CONSTRAINT "quick_items_done" CHECK (("quick_items"."status" = 'done') = ("quick_items"."done_on" is not null) and ("quick_items"."done_on" is null) = ("quick_items"."done_at" is null)),
	CONSTRAINT "quick_items_title" CHECK (length("quick_items"."title") between 1 and 300)
);
--> statement-breakpoint
ALTER TABLE "quick_items" ADD CONSTRAINT "quick_items_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quick_items" ADD CONSTRAINT "quick_items_client_id_client_accounts_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quick_items" ADD CONSTRAINT "quick_items_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "quick_items_owner" ON "quick_items" USING btree ("owner_id","status","day");