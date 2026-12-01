ALTER TABLE "month_closes" ADD COLUMN "invoice_id" uuid;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "month_close_id" uuid;--> statement-breakpoint
ALTER TABLE "month_closes" ADD CONSTRAINT "month_closes_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_month_close_id_month_closes_id_fk" FOREIGN KEY ("month_close_id") REFERENCES "public"."month_closes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invoices_month_close" ON "invoices" USING btree ("month_close_id");