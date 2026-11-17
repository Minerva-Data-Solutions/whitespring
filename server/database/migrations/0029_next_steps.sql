CREATE TABLE "client_next_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"title" text NOT NULL,
	"assignee_id" text NOT NULL,
	"due_date" date NOT NULL,
	"due_time" text,
	"status" text DEFAULT 'open' NOT NULL,
	"done_at" timestamp with time zone,
	"done_by" text,
	"activity_id" uuid,
	"task_id" uuid,
	"cancel_reason" text,
	"created_by" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "client_next_steps_status" CHECK ("client_next_steps"."status" in ('open', 'done', 'cancelled')),
	CONSTRAINT "client_next_steps_time" CHECK ("client_next_steps"."due_time" is null or "client_next_steps"."due_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "client_next_steps_closed" CHECK (("client_next_steps"."status" = 'open') = ("client_next_steps"."done_at" is null))
);
--> statement-breakpoint
ALTER TABLE "client_next_steps" ADD CONSTRAINT "client_next_steps_client_id_client_accounts_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_next_steps" ADD CONSTRAINT "client_next_steps_assignee_id_user_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_next_steps" ADD CONSTRAINT "client_next_steps_done_by_user_id_fk" FOREIGN KEY ("done_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_next_steps" ADD CONSTRAINT "client_next_steps_activity_id_client_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."client_activities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_next_steps" ADD CONSTRAINT "client_next_steps_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_next_steps" ADD CONSTRAINT "client_next_steps_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_next_steps_assignee" ON "client_next_steps" USING btree ("assignee_id","status","due_date");--> statement-breakpoint
CREATE INDEX "client_next_steps_client" ON "client_next_steps" USING btree ("client_id","status","due_date");