CREATE TABLE "description_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" uuid NOT NULL,
	"agent_id" text NOT NULL,
	"requested_by" text NOT NULL,
	"thread_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"answered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "description_requests_type" CHECK ("description_requests"."resource_type" in ('task', 'project'))
);
--> statement-breakpoint
CREATE TABLE "description_suggestions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" uuid NOT NULL,
	"author_id" text NOT NULL,
	"requested_by" text,
	"thread_id" uuid,
	"base_version" integer NOT NULL,
	"base_matched" boolean NOT NULL,
	"base_description" text,
	"body" text NOT NULL,
	"note" text,
	"status" text DEFAULT 'open' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "description_suggestions_type" CHECK ("description_suggestions"."resource_type" in ('task', 'project')),
	CONSTRAINT "description_suggestions_status" CHECK ("description_suggestions"."status" in ('open', 'accepted', 'rejected', 'replaced')),
	CONSTRAINT "description_suggestions_decided" CHECK (("description_suggestions"."status" in ('accepted', 'rejected')) = ("description_suggestions"."decided_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "description_requests" ADD CONSTRAINT "description_requests_agent_id_user_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "description_requests" ADD CONSTRAINT "description_requests_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "description_requests" ADD CONSTRAINT "description_requests_thread_id_agent_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."agent_threads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "description_requests" ADD CONSTRAINT "description_requests_message_id_agent_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."agent_messages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "description_suggestions" ADD CONSTRAINT "description_suggestions_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "description_suggestions" ADD CONSTRAINT "description_suggestions_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "description_suggestions" ADD CONSTRAINT "description_suggestions_thread_id_agent_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."agent_threads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "description_suggestions" ADD CONSTRAINT "description_suggestions_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "description_requests_resource" ON "description_requests" USING btree ("resource_type","resource_id","agent_id");--> statement-breakpoint
CREATE UNIQUE INDEX "description_suggestions_one_open" ON "description_suggestions" USING btree ("resource_type","resource_id","author_id") WHERE status = 'open';--> statement-breakpoint
CREATE INDEX "description_suggestions_resource" ON "description_suggestions" USING btree ("resource_type","resource_id","status");--> statement-breakpoint
CREATE INDEX "description_suggestions_requested" ON "description_suggestions" USING btree ("requested_by","status");