CREATE TABLE "client_request_tasks" (
	"request_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "client_request_tasks_request_id_task_id_pk" PRIMARY KEY("request_id","task_id")
);
--> statement-breakpoint
CREATE TABLE "client_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"created_by" text NOT NULL,
	"created_by_team" boolean DEFAULT false NOT NULL,
	"closed_reason" text,
	"closed_at" timestamp with time zone,
	"closed_by" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "client_requests_kind" CHECK ("client_requests"."kind" in ('question', 'change', 'issue')),
	CONSTRAINT "client_requests_status" CHECK ("client_requests"."status" in ('new', 'in_progress', 'resolved', 'discarded')),
	CONSTRAINT "client_requests_closed" CHECK (("client_requests"."status" in ('resolved', 'discarded')) = ("client_requests"."closed_at" is not null)),
	CONSTRAINT "client_requests_discard_reason" CHECK ("client_requests"."status" <> 'discarded' or "client_requests"."closed_reason" is not null)
);
--> statement-breakpoint
ALTER TABLE "client_request_tasks" ADD CONSTRAINT "client_request_tasks_request_id_client_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."client_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_request_tasks" ADD CONSTRAINT "client_request_tasks_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_request_tasks" ADD CONSTRAINT "client_request_tasks_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_requests" ADD CONSTRAINT "client_requests_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_requests" ADD CONSTRAINT "client_requests_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_requests" ADD CONSTRAINT "client_requests_closed_by_user_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_requests_project" ON "client_requests" USING btree ("project_id","status");