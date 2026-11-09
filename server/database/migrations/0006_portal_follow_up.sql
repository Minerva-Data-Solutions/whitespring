ALTER TABLE "milestones" ADD COLUMN "shared_with_client" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "client_objective" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "client_status" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "published_objective" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "published_status" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "published_by" text;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_published_by_user_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;