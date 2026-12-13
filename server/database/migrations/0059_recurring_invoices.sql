CREATE TABLE "recurring_invoice_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recurring_invoice_id" uuid NOT NULL,
	"period_index" integer NOT NULL,
	"start_on" date NOT NULL,
	"end_on" date NOT NULL,
	"issue_on" date NOT NULL,
	"amount" numeric(16, 2) NOT NULL,
	"invoice_id" uuid,
	"skipped" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_invoice_period_dates" CHECK ("recurring_invoice_periods"."end_on" >= "recurring_invoice_periods"."start_on" and "recurring_invoice_periods"."period_index" >= 0)
);
--> statement-breakpoint
CREATE TABLE "recurring_invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"description" text NOT NULL,
	"currency" char(3) NOT NULL,
	"amount" numeric(16, 2) NOT NULL,
	"tax_rate_id" uuid,
	"tax_exemption_id" uuid,
	"start_on" date NOT NULL,
	"end_on" date,
	"period_count" integer,
	"unit" text NOT NULL,
	"every" integer NOT NULL,
	"alignment" text NOT NULL,
	"timing" text NOT NULL,
	"period_index" integer DEFAULT 0 NOT NULL,
	"next_on" date,
	"status" text DEFAULT 'active' NOT NULL,
	"mode" text DEFAULT 'draft' NOT NULL,
	"authorized_by" text,
	"authorized_email" text,
	"authorized_tax_percent" numeric(6, 3),
	"extra" jsonb,
	"error" text,
	"created_by" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_invoice_term" CHECK ("recurring_invoices"."every" between 1 and 24 and "recurring_invoices"."period_index" >= 0 and ("recurring_invoices"."period_count" is null or "recurring_invoices"."period_count" > 0) and ("recurring_invoices"."end_on" is null or ("recurring_invoices"."period_count" is null and "recurring_invoices"."end_on" >= "recurring_invoices"."start_on"))),
	CONSTRAINT "recurring_invoice_price" CHECK ("recurring_invoices"."amount" > 0 and ("recurring_invoices"."tax_rate_id" is null or "recurring_invoices"."tax_exemption_id" is null)),
	CONSTRAINT "recurring_invoice_authority" CHECK ("recurring_invoices"."mode" in ('draft','issue','send') and ("recurring_invoices"."mode" = 'draft' or "recurring_invoices"."authorized_by" is not null) and ("recurring_invoices"."mode" = 'send') = ("recurring_invoices"."authorized_email" is not null))
);
--> statement-breakpoint
ALTER TABLE "recurring_invoice_periods" ADD CONSTRAINT "recurring_invoice_periods_recurring_invoice_id_recurring_invoices_id_fk" FOREIGN KEY ("recurring_invoice_id") REFERENCES "public"."recurring_invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_invoice_periods" ADD CONSTRAINT "recurring_invoice_periods_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_invoices" ADD CONSTRAINT "recurring_invoices_client_id_client_accounts_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_invoices" ADD CONSTRAINT "recurring_invoices_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_invoices" ADD CONSTRAINT "recurring_invoices_tax_rate_id_tax_rates_id_fk" FOREIGN KEY ("tax_rate_id") REFERENCES "public"."tax_rates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_invoices" ADD CONSTRAINT "recurring_invoices_tax_exemption_id_tax_exemptions_id_fk" FOREIGN KEY ("tax_exemption_id") REFERENCES "public"."tax_exemptions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_invoices" ADD CONSTRAINT "recurring_invoices_authorized_by_user_id_fk" FOREIGN KEY ("authorized_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_invoices" ADD CONSTRAINT "recurring_invoices_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "recurring_invoice_period_once" ON "recurring_invoice_periods" USING btree ("recurring_invoice_id","period_index");--> statement-breakpoint
CREATE UNIQUE INDEX "recurring_invoice_document_once" ON "recurring_invoice_periods" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "recurring_invoices_due" ON "recurring_invoices" USING btree ("status","next_on");--> statement-breakpoint
CREATE INDEX "recurring_invoices_client" ON "recurring_invoices" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "recurring_invoices_company" ON "recurring_invoices" USING btree ("legal_entity_id");