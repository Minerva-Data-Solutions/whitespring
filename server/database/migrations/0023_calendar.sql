CREATE TABLE "calendar_busy" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"connection_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"tentative" boolean DEFAULT false NOT NULL,
	CONSTRAINT "calendar_busy_positive" CHECK ("calendar_busy"."ends_at" > "calendar_busy"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "calendar_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"server_url" text,
	"username" text,
	"secret_enc" text NOT NULL,
	"secret_key_id" text NOT NULL,
	"calendar_id" text,
	"calendars" jsonb,
	"busy_calendars" jsonb,
	"sync_cursor" text,
	"channel_id" text,
	"channel_token_hash" text,
	"channel_resource_id" text,
	"channel_expires_at" timestamp with time zone,
	"status" text DEFAULT 'ok' NOT NULL,
	"last_error_code" text,
	"last_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "calendar_connections_provider" CHECK ("calendar_connections"."provider" in ('google', 'caldav')),
	CONSTRAINT "calendar_connections_status" CHECK ("calendar_connections"."status" in ('ok', 'syncing', 'reauth', 'error'))
);
--> statement-breakpoint
CREATE TABLE "calendar_event_links" (
	"block_id" uuid PRIMARY KEY NOT NULL,
	"connection_id" uuid NOT NULL,
	"event_ref" text NOT NULL,
	"etag" text,
	"published_version" integer NOT NULL,
	"remote_updated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calendar_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"connection_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"target" text,
	"run_after" timestamp with time zone DEFAULT now() NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error_code" text,
	"done_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "calendar_busy" ADD CONSTRAINT "calendar_busy_connection_id_calendar_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."calendar_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_connections" ADD CONSTRAINT "calendar_connections_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_event_links" ADD CONSTRAINT "calendar_event_links_block_id_planned_blocks_id_fk" FOREIGN KEY ("block_id") REFERENCES "public"."planned_blocks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_event_links" ADD CONSTRAINT "calendar_event_links_connection_id_calendar_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."calendar_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_jobs" ADD CONSTRAINT "calendar_jobs_connection_id_calendar_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."calendar_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calendar_busy_connection" ON "calendar_busy" USING btree ("connection_id","starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "calendar_connections_user" ON "calendar_connections" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "calendar_event_links_connection" ON "calendar_event_links" USING btree ("connection_id");--> statement-breakpoint
CREATE INDEX "calendar_jobs_pending" ON "calendar_jobs" USING btree ("run_after") WHERE done_at is null;