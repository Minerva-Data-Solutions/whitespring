CREATE TABLE "assistant_change_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"change_set_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"kind" text NOT NULL,
	"draft" jsonb NOT NULL,
	"quote" text NOT NULL,
	"group_key" text,
	"target_type" text NOT NULL,
	"target_id" uuid,
	"candidates" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"current" jsonb,
	"selected" boolean NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"result" jsonb,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assistant_change_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread_id" uuid NOT NULL,
	"message_id" uuid,
	"status" text DEFAULT 'open' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assistant_messages" ADD COLUMN "kind" text DEFAULT 'text' NOT NULL;--> statement-breakpoint
ALTER TABLE "assistant_change_items" ADD CONSTRAINT "assistant_change_items_change_set_id_assistant_change_sets_id_fk" FOREIGN KEY ("change_set_id") REFERENCES "public"."assistant_change_sets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_change_sets" ADD CONSTRAINT "assistant_change_sets_thread_id_assistant_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."assistant_threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_change_sets" ADD CONSTRAINT "assistant_change_sets_message_id_assistant_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."assistant_messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "assistant_change_items_position" ON "assistant_change_items" USING btree ("change_set_id","position");--> statement-breakpoint
CREATE INDEX "assistant_change_sets_thread" ON "assistant_change_sets" USING btree ("thread_id","created_at");