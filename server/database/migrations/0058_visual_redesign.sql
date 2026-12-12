CREATE TABLE "hourly_prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid,
	"hourly_amount" numeric(12, 2),
	"currency" char(3) NOT NULL,
	"valid_from" date NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hourly_prices_scope_day" UNIQUE NULLS NOT DISTINCT("client_id","valid_from"),
	CONSTRAINT "hourly_prices_positive" CHECK ("hourly_prices"."hourly_amount" is null or "hourly_prices"."hourly_amount" >= 0),
	CONSTRAINT "hourly_prices_company_amount" CHECK ("hourly_prices"."client_id" is not null or "hourly_prices"."hourly_amount" is not null)
);
--> statement-breakpoint
ALTER TABLE "project_health_acks" ALTER COLUMN "reason" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "budget_revisions" ADD COLUMN "hourly_amount" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "reviewer_id" text;--> statement-breakpoint
ALTER TABLE "project_hourly_rates" ADD COLUMN "inherited_from" text;--> statement-breakpoint
ALTER TABLE "hourly_prices" ADD CONSTRAINT "hourly_prices_client_id_client_accounts_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hourly_prices" ADD CONSTRAINT "hourly_prices_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_reviewer_id_user_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tasks_reviewer_idx" ON "tasks" USING btree ("reviewer_id");--> statement-breakpoint
-- Each hourly revision keeps the price it was made with (visual-redesign 03): the existing ones take the project's price
-- on their effective date, once. Nothing else changes; a revision without a price there stays without one.
UPDATE "budget_revisions" br SET "hourly_amount" = r."hourly_amount"
FROM "projects" p, "project_hourly_rates" r
WHERE p."id" = br."project_id" AND p."contract_type" = 'hourly' AND r."project_id" = br."project_id"
  AND r."valid_from" <= br."effective_date" AND (r."valid_to" IS NULL OR r."valid_to" >= br."effective_date") AND br."hourly_amount" IS NULL;
