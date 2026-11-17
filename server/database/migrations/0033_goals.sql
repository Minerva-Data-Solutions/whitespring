CREATE TABLE "goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope" text NOT NULL,
	"owner_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"period" text NOT NULL,
	"starts_on" date NOT NULL,
	"measure" text NOT NULL,
	"target" integer,
	"count" integer DEFAULT 0 NOT NULL,
	"done_at" timestamp with time zone,
	"reached_at" timestamp with time zone,
	"status" text DEFAULT 'open' NOT NULL,
	"outcome" text,
	"close_note" text,
	"closed_at" timestamp with time zone,
	"closed_by" text,
	"carried_from_id" uuid,
	"repeats" boolean DEFAULT false NOT NULL,
	"repeat_root_id" uuid,
	"archived_at" timestamp with time zone,
	"created_by" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "goals_scope" CHECK ("goals"."scope" in ('company', 'personal')),
	CONSTRAINT "goals_period_check" CHECK ("goals"."period" in ('week', 'month')),
	CONSTRAINT "goals_measure" CHECK ("goals"."measure" in ('counter', 'items', 'binary')),
	CONSTRAINT "goals_target" CHECK (("goals"."measure" = 'counter') = ("goals"."target" is not null) and ("goals"."target" is null or "goals"."target" > 0)),
	CONSTRAINT "goals_count" CHECK ("goals"."count" >= 0),
	CONSTRAINT "goals_closed" CHECK (("goals"."status" = 'closed') = ("goals"."outcome" is not null) and ("goals"."outcome" is null) = ("goals"."closed_at" is null)),
	CONSTRAINT "goals_outcome" CHECK ("goals"."outcome" is null or "goals"."outcome" in ('achieved', 'partial', 'missed', 'dropped')),
	CONSTRAINT "goals_title" CHECK (length("goals"."title") between 1 and 300)
);
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "goal_id" uuid;--> statement-breakpoint
ALTER TABLE "quick_items" ADD COLUMN "goal_id" uuid;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_closed_by_user_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_carried_from_id_goals_id_fk" FOREIGN KEY ("carried_from_id") REFERENCES "public"."goals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "goals_period" ON "goals" USING btree ("period","starts_on");--> statement-breakpoint
CREATE INDEX "goals_owner" ON "goals" USING btree ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "goals_repeat_period" ON "goals" USING btree ("repeat_root_id","starts_on") WHERE "goals"."repeat_root_id" is not null;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quick_items" ADD CONSTRAINT "quick_items_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE set null ON UPDATE no action;