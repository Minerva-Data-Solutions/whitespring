CREATE TABLE "private_notes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"vault_id" uuid NOT NULL,
	"ciphertext" text NOT NULL,
	"shown_on" date,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "private_vaults" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"by_password" jsonb NOT NULL,
	"by_recovery" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "private_vaults_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "show_well_done" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "well_done_week_closed" date;--> statement-breakpoint
ALTER TABLE "well_done_hangs" ADD COLUMN "shown_on" date;--> statement-breakpoint
ALTER TABLE "private_notes" ADD CONSTRAINT "private_notes_vault_id_private_vaults_id_fk" FOREIGN KEY ("vault_id") REFERENCES "public"."private_vaults"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "private_vaults" ADD CONSTRAINT "private_vaults_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "private_notes_vault" ON "private_notes" USING btree ("vault_id","created_at");