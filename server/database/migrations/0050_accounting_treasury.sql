CREATE TABLE "treasury_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"account_id" uuid NOT NULL,
	"to_account_id" uuid,
	"moved_on" date NOT NULL,
	"amount" numeric(16, 2) NOT NULL,
	"concept" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "treasury_movements_kind" CHECK ("treasury_movements"."kind" in ('transfer', 'adjustment')),
	CONSTRAINT "treasury_movements_shape" CHECK (("treasury_movements"."kind" = 'transfer' and "treasury_movements"."to_account_id" is not null and "treasury_movements"."to_account_id" <> "treasury_movements"."account_id" and "treasury_movements"."amount" > 0) or ("treasury_movements"."kind" = 'adjustment' and "treasury_movements"."to_account_id" is null and "treasury_movements"."amount" <> 0 and "treasury_movements"."concept" is not null))
);
--> statement-breakpoint
ALTER TABLE "bank_accounts" ALTER COLUMN "iban" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "bank_accounts" ADD COLUMN "kind" text DEFAULT 'bank' NOT NULL;--> statement-breakpoint
ALTER TABLE "bank_accounts" ADD COLUMN "opening_balance" numeric(16, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "bank_accounts" ADD COLUMN "opening_date" date DEFAULT current_date NOT NULL;--> statement-breakpoint
ALTER TABLE "treasury_movements" ADD CONSTRAINT "treasury_movements_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury_movements" ADD CONSTRAINT "treasury_movements_account_id_bank_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."bank_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury_movements" ADD CONSTRAINT "treasury_movements_to_account_id_bank_accounts_id_fk" FOREIGN KEY ("to_account_id") REFERENCES "public"."bank_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury_movements" ADD CONSTRAINT "treasury_movements_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "treasury_movements_account" ON "treasury_movements" USING btree ("account_id","moved_on");--> statement-breakpoint
CREATE INDEX "treasury_movements_to_account" ON "treasury_movements" USING btree ("to_account_id","moved_on");--> statement-breakpoint
CREATE INDEX "treasury_movements_entity" ON "treasury_movements" USING btree ("legal_entity_id","moved_on");--> statement-breakpoint
ALTER TABLE "bank_accounts" ADD CONSTRAINT "bank_accounts_kind" CHECK ("bank_accounts"."kind" in ('bank', 'cash', 'card'));--> statement-breakpoint
ALTER TABLE "bank_accounts" ADD CONSTRAINT "bank_accounts_iban" CHECK ("bank_accounts"."kind" <> 'bank' or "bank_accounts"."iban" is not null);--> statement-breakpoint
ALTER TABLE "bank_accounts" ADD CONSTRAINT "bank_accounts_default_bank" CHECK (not "bank_accounts"."is_default" or "bank_accounts"."kind" = 'bank');--> statement-breakpoint
-- Existing accounts (accounting-treasury, preg. 9): banks (the column default) with opening balance 0 (the column
-- default) on the day they were created, in the instance time zone.
UPDATE "bank_accounts" SET "opening_date" = ("created_at" AT TIME ZONE coalesce((SELECT s."timezone" FROM "instance_settings" s WHERE s."id" = 1), 'UTC'))::date;
