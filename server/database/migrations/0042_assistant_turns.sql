ALTER TABLE "assistant_threads" ADD COLUMN "turn_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "assistant_usage" ADD COLUMN "unpriced_tokens_in" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "assistant_usage" ADD COLUMN "unpriced_tokens_out" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- A month whose cost was unknown keeps its tokens as unpriced; the known cost starts at 0 (nothing is lost).
UPDATE "assistant_usage" SET "unpriced_tokens_in" = "tokens_in", "unpriced_tokens_out" = "tokens_out", "cost" = 0 WHERE "cost" IS NULL;--> statement-breakpoint
ALTER TABLE "assistant_usage" ALTER COLUMN "cost" SET DEFAULT '0';--> statement-breakpoint
ALTER TABLE "assistant_usage" ALTER COLUMN "cost" SET NOT NULL;
