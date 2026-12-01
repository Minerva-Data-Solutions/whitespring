CREATE TABLE "bank_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"name" text NOT NULL,
	"holder" text,
	"bank_name" text,
	"iban" text NOT NULL,
	"bic" text,
	"currency" char(3) NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bank_accounts_default_active" CHECK (not "bank_accounts"."is_default" or "bank_accounts"."active")
);
--> statement-breakpoint
ALTER TABLE "internal_memberships" ADD COLUMN "can_manage_accounting" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "invitations" ADD COLUMN "can_manage_accounting" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "legal_name" text;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "address_line1" text;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "address_line2" text;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "postal_code" text;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "region" text;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "registry_text" text;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "logo_file_id" uuid;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "accent_color" text;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "footer_text" text;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "default_notes" text;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "default_due_days" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "address_line1" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "address_line2" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "postal_code" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "region" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "country" char(2);--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "is_business" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "billing_email" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "due_days" integer;--> statement-breakpoint
ALTER TABLE "bank_accounts" ADD CONSTRAINT "bank_accounts_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bank_accounts_entity" ON "bank_accounts" USING btree ("legal_entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bank_accounts_one_default" ON "bank_accounts" USING btree ("legal_entity_id") WHERE is_default and active;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_logo_file_id_files_id_fk" FOREIGN KEY ("logo_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_accent_color" CHECK ("legal_entities"."accent_color" is null or "legal_entities"."accent_color" ~ '^#[0-9a-fA-F]{6}$');--> statement-breakpoint
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_default_due_days" CHECK ("legal_entities"."default_due_days" between 0 and 365);--> statement-breakpoint
ALTER TABLE "client_accounts" ADD CONSTRAINT "client_accounts_due_days" CHECK ("client_accounts"."due_days" is null or "client_accounts"."due_days" between 0 and 365);--> statement-breakpoint
-- Existing admins keep everything they could do (accounting 14): they get the accounting flag.
UPDATE "internal_memberships" m SET "can_manage_accounting" = true FROM "user" u WHERE u."id" = m."user_id" AND u."role" = 'admin';
