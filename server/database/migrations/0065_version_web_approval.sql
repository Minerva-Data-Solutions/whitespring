ALTER TABLE "deliverable_versions" ADD COLUMN "url" text;--> statement-breakpoint
ALTER TABLE "deliverable_versions" ADD COLUMN "approval_requested" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "deliverable_versions" ADD COLUMN "due_date" date;--> statement-breakpoint
ALTER TABLE "deliverable_versions" ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "deliverable_versions" ADD COLUMN "last_reminded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deliverable_versions" ADD COLUMN "last_reminded_by" text;--> statement-breakpoint
ALTER TABLE "deliverable_versions" ADD CONSTRAINT "deliverable_versions_last_reminded_by_user_id_fk" FOREIGN KEY ("last_reminded_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliverable_versions" ADD CONSTRAINT "deliverable_versions_due" CHECK ("deliverable_versions"."due_date" is null or "deliverable_versions"."approval_requested");