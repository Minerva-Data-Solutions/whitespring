ALTER TABLE "invoices" ADD COLUMN "number" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "issued_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "issued_by" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "issuer_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "client_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "rectifies_invoice_id" uuid;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "rectify_reason" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_issued_by_user_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_rectifies_invoice_id_invoices_id_fk" FOREIGN KEY ("rectifies_invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_number" ON "invoices" USING btree ("legal_entity_id","kind","number") WHERE number is not null;--> statement-breakpoint
CREATE INDEX "invoices_rectifies" ON "invoices" USING btree ("rectifies_invoice_id");--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_number_issued" CHECK (("invoices"."number" is null) = ("invoices"."status" = 'draft'));--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_issued_frozen" CHECK ("invoices"."status" = 'draft' or ("invoices"."issue_date" is not null and "invoices"."issued_at" is not null and "invoices"."issued_by" is not null and "invoices"."issuer_snapshot" is not null and "invoices"."client_snapshot" is not null and "invoices"."total" is not null));--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_credit_note" CHECK (("invoices"."kind" = 'credit_note') = ("invoices"."rectifies_invoice_id" is not null) and ("invoices"."kind" <> 'credit_note' or "invoices"."rectify_reason" is not null));--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_cancelled_invoice" CHECK ("invoices"."status" <> 'cancelled' or "invoices"."kind" = 'invoice');