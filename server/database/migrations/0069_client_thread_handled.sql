CREATE TABLE "client_thread_handled" (
	"resource_type" text NOT NULL,
	"resource_id" uuid NOT NULL,
	"handled_through" timestamp with time zone NOT NULL,
	"by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "client_thread_handled_resource_type_resource_id_pk" PRIMARY KEY("resource_type","resource_id"),
	CONSTRAINT "client_thread_handled_type" CHECK ("client_thread_handled"."resource_type" in ('deliverable', 'client_request'))
);
--> statement-breakpoint
ALTER TABLE "client_thread_handled" ADD CONSTRAINT "client_thread_handled_by_user_id_fk" FOREIGN KEY ("by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;