ALTER TABLE "client_accounts" ADD COLUMN "stage" text DEFAULT 'prospect' NOT NULL;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "stage_changed_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "lost_reason" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "lost_note" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "sales_owner_id" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "website" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD CONSTRAINT "client_accounts_sales_owner_id_user_id_fk" FOREIGN KEY ("sales_owner_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_accounts_stage" ON "client_accounts" USING btree ("stage");--> statement-breakpoint
ALTER TABLE "client_accounts" ADD CONSTRAINT "client_accounts_stage_check" CHECK ("client_accounts"."stage" in ('prospect', 'talking', 'proposal_sent', 'active', 'on_hold', 'lost'));--> statement-breakpoint
ALTER TABLE "client_accounts" ADD CONSTRAINT "client_accounts_lost_reason" CHECK ("client_accounts"."stage" <> 'lost' or "client_accounts"."lost_reason" is not null);--> statement-breakpoint
-- Existing clients (clients-pipeline 02), placed by their projects; nothing else changes.
UPDATE "client_accounts" c SET "stage" = CASE
  WHEN EXISTS (SELECT 1 FROM "projects" p WHERE p."client_id" = c."id" AND p."status" IN ('active', 'on_hold')) THEN 'active'
  WHEN EXISTS (SELECT 1 FROM "projects" p WHERE p."client_id" = c."id" AND p."status" = 'draft') THEN 'talking'
  WHEN EXISTS (SELECT 1 FROM "projects" p WHERE p."client_id" = c."id") THEN 'on_hold'
  ELSE 'prospect' END;
--> statement-breakpoint
-- Sales owner: the owner of the most recent open project (active or on hold first, then draft), if any.
UPDATE "client_accounts" c SET "sales_owner_id" = (
  SELECT p."owner_id" FROM "projects" p JOIN "user" u ON u."id" = p."owner_id"
  WHERE p."client_id" = c."id" AND p."status" IN ('active', 'on_hold', 'draft') AND u."kind" = 'person'
  ORDER BY (p."status" = 'draft'), p."updated_at" DESC LIMIT 1
);
