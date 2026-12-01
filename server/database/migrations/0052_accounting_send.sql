CREATE TABLE "share_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"uses" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "share_links_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "share_links_resource_type" CHECK ("share_links"."resource_type" in ('invoice', 'quote')),
	CONSTRAINT "share_links_expiry" CHECK ("share_links"."expires_at" > "share_links"."created_at"),
	CONSTRAINT "share_links_revoked" CHECK (("share_links"."revoked_at" is null) = ("share_links"."revoked_by" is null)),
	CONSTRAINT "share_links_uses" CHECK ("share_links"."uses" >= 0)
);
--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "cc" text;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "attachment_file_id" uuid;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "attachment_name" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "sent_to" text[];--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "sent_via" text;--> statement-breakpoint
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_revoked_by_user_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "share_links_resource" ON "share_links" USING btree ("resource_type","resource_id","created_at");--> statement-breakpoint
ALTER TABLE "email_outbox" ADD CONSTRAINT "email_outbox_attachment_file_id_files_id_fk" FOREIGN KEY ("attachment_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD CONSTRAINT "email_outbox_attachment" CHECK (("email_outbox"."attachment_file_id" is null) = ("email_outbox"."attachment_name" is null));--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_sent" CHECK (("invoices"."sent_at" is null) = ("invoices"."sent_via" is null) and ("invoices"."sent_at" is null or ("invoices"."status" <> 'draft' and "invoices"."sent_to" is not null and "invoices"."sent_via" in ('email', 'manual'))));