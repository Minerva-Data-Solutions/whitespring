ALTER TABLE "user" ADD COLUMN "tree_species" text DEFAULT 'oak' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "share_work_tree" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_tree_species" CHECK ("user"."tree_species" in ('oak', 'bonsai', 'fir', 'pine', 'cherry'));