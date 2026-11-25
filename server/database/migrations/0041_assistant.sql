CREATE TABLE "assistant_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread_id" uuid NOT NULL,
	"message_id" uuid,
	"tool_call_id" text NOT NULL,
	"operation" text NOT NULL,
	"args" jsonb NOT NULL,
	"kind" text NOT NULL,
	"proposal_id" uuid,
	"status" text DEFAULT 'pending' NOT NULL,
	"result" jsonb,
	"decided_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assistant_actions_approval" CHECK (("assistant_actions"."kind" = 'approval') = ("assistant_actions"."proposal_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "assistant_codex_credentials" (
	"user_id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"secret" text NOT NULL,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assistant_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"role" text NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"tool_name" text,
	"tool_status" text,
	"resource_type" text,
	"resource_id" text,
	"tool_call_id" text,
	"tool_args" jsonb,
	"tool_output" text,
	"tokens_in" integer,
	"tokens_out" integer,
	"idempotency_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assistant_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"codex_enabled" boolean DEFAULT false NOT NULL,
	"monthly_limit" numeric(14, 6),
	"person_limit" numeric(14, 6),
	"retention_days" integer,
	"notice_accepted_at" timestamp with time zone,
	"notice_accepted_by" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assistant_settings_singleton" CHECK ("assistant_settings"."id" = 1),
	CONSTRAINT "assistant_settings_limits" CHECK (("assistant_settings"."monthly_limit" is null or "assistant_settings"."monthly_limit" >= 0) and ("assistant_settings"."person_limit" is null or "assistant_settings"."person_limit" >= 0)),
	CONSTRAINT "assistant_settings_retention" CHECK ("assistant_settings"."retention_days" is null or "assistant_settings"."retention_days" between 1 and 3650)
);
--> statement-breakpoint
CREATE TABLE "assistant_threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"via" text DEFAULT 'api' NOT NULL,
	"context_type" text,
	"context_id" uuid,
	"toolsets" text[] DEFAULT '{}'::text[] NOT NULL,
	"archived_at" timestamp with time zone,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assistant_threads_context" CHECK (("assistant_threads"."context_type" is null) = ("assistant_threads"."context_id" is null))
);
--> statement-breakpoint
CREATE TABLE "assistant_usage" (
	"user_id" text NOT NULL,
	"month" date NOT NULL,
	"turns" integer DEFAULT 0 NOT NULL,
	"tokens_in" integer DEFAULT 0 NOT NULL,
	"tokens_out" integer DEFAULT 0 NOT NULL,
	"cost" numeric(14, 6),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assistant_usage_month" CHECK (extract(day from "assistant_usage"."month") = 1)
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "assistant_notice_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "api_tokens" ADD COLUMN "assistant_thread_id" uuid;--> statement-breakpoint
ALTER TABLE "api_tokens" ADD COLUMN "assistant_via" text;--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "via_assistant_thread_id" uuid;--> statement-breakpoint
ALTER TABLE "assistant_actions" ADD CONSTRAINT "assistant_actions_thread_id_assistant_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."assistant_threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_actions" ADD CONSTRAINT "assistant_actions_message_id_assistant_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."assistant_messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_codex_credentials" ADD CONSTRAINT "assistant_codex_credentials_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_messages" ADD CONSTRAINT "assistant_messages_thread_id_assistant_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."assistant_threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_settings" ADD CONSTRAINT "assistant_settings_notice_accepted_by_user_id_fk" FOREIGN KEY ("notice_accepted_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_threads" ADD CONSTRAINT "assistant_threads_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_usage" ADD CONSTRAINT "assistant_usage_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistant_actions_thread" ON "assistant_actions" USING btree ("thread_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "assistant_messages_seq" ON "assistant_messages" USING btree ("thread_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "assistant_messages_key" ON "assistant_messages" USING btree ("thread_id","idempotency_key") WHERE "assistant_messages"."idempotency_key" is not null;--> statement-breakpoint
CREATE INDEX "assistant_threads_user" ON "assistant_threads" USING btree ("user_id","last_activity_at");--> statement-breakpoint
CREATE UNIQUE INDEX "assistant_usage_person_month" ON "assistant_usage" USING btree ("user_id","month");--> statement-breakpoint
ALTER TABLE "api_tokens" ADD CONSTRAINT "api_tokens_assistant_thread_id_assistant_threads_id_fk" FOREIGN KEY ("assistant_thread_id") REFERENCES "public"."assistant_threads"("id") ON DELETE set null ON UPDATE no action;