CREATE TABLE "quote_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"catalog_item_id" uuid,
	"description" text NOT NULL,
	"quantity" numeric(12, 3) NOT NULL,
	"unit" text NOT NULL,
	"unit_price" numeric(12, 2) NOT NULL,
	"discount_percent" numeric(6, 3),
	"tax_rate_id" uuid,
	"tax_percent" numeric(6, 3),
	"tax_exemption_id" uuid,
	"base" numeric(16, 2) NOT NULL,
	"tax" numeric(16, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quote_lines_unit" CHECK ("quote_lines"."unit" in ('hour', 'day', 'month', 'unit')),
	CONSTRAINT "quote_lines_discount" CHECK ("quote_lines"."discount_percent" is null or "quote_lines"."discount_percent" between 0 and 100),
	CONSTRAINT "quote_lines_one_tax" CHECK ("quote_lines"."tax_rate_id" is null or "quote_lines"."tax_exemption_id" is null),
	CONSTRAINT "quote_lines_tax_percent" CHECK (("quote_lines"."tax_rate_id" is null) = ("quote_lines"."tax_percent" is null))
);
--> statement-breakpoint
CREATE TABLE "quote_milestones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"label" text NOT NULL,
	"percent" numeric(6, 3),
	"amount" numeric(16, 2),
	"expected_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quote_milestones_share" CHECK (("quote_milestones"."percent" is null) <> ("quote_milestones"."amount" is null)),
	CONSTRAINT "quote_milestones_percent" CHECK ("quote_milestones"."percent" is null or ("quote_milestones"."percent" > 0 and "quote_milestones"."percent" <= 100)),
	CONSTRAINT "quote_milestones_amount" CHECK ("quote_milestones"."amount" is null or "quote_milestones"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "quote_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"planned_project_id" uuid,
	"project_id" uuid,
	"number" text,
	"revision" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"currency" char(3) NOT NULL,
	"issue_date" date,
	"valid_until" date,
	"discount_kind" text,
	"discount_value" numeric(14, 3),
	"notes" text,
	"second_locale" text,
	"bank_account_id" uuid,
	"subtotal" numeric(16, 2) DEFAULT '0' NOT NULL,
	"discount_amount" numeric(16, 2) DEFAULT '0' NOT NULL,
	"net_total" numeric(16, 2) DEFAULT '0' NOT NULL,
	"tax_total" numeric(16, 2) DEFAULT '0',
	"total" numeric(16, 2) DEFAULT '0',
	"pdf_file_id" uuid,
	"sent_at" timestamp with time zone,
	"sent_to" text[],
	"sent_via" text,
	"decided_at" timestamp with time zone,
	"reject_reason" text,
	"created_by" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quotes_status" CHECK ("quotes"."status" in ('draft', 'sent', 'accepted', 'rejected')),
	CONSTRAINT "quotes_revision" CHECK ("quotes"."revision" >= 1),
	CONSTRAINT "quotes_discount" CHECK (("quotes"."discount_kind" is null) = ("quotes"."discount_value" is null) and ("quotes"."discount_kind" is null or "quotes"."discount_kind" in ('percent', 'amount'))),
	CONSTRAINT "quotes_discount_value" CHECK ("quotes"."discount_value" is null or ("quotes"."discount_value" >= 0 and ("quotes"."discount_kind" <> 'percent' or "quotes"."discount_value" <= 100))),
	CONSTRAINT "quotes_second_locale" CHECK ("quotes"."second_locale" is null or "quotes"."second_locale" in ('es', 'en')),
	CONSTRAINT "quotes_total_complete" CHECK (("quotes"."tax_total" is null) = ("quotes"."total" is null)),
	CONSTRAINT "quotes_number_sent" CHECK ("quotes"."status" = 'draft' or ("quotes"."number" is not null and "quotes"."issue_date" is not null and "quotes"."sent_at" is not null and "quotes"."total" is not null)),
	CONSTRAINT "quotes_sent" CHECK (("quotes"."sent_at" is null) = ("quotes"."sent_via" is null) and ("quotes"."sent_at" is null or ("quotes"."status" <> 'draft' and "quotes"."sent_to" is not null and "quotes"."sent_via" in ('email', 'manual')))),
	CONSTRAINT "quotes_pdf_sent" CHECK ("quotes"."pdf_file_id" is null or "quotes"."status" <> 'draft'),
	CONSTRAINT "quotes_decided" CHECK (("quotes"."decided_at" is not null) = ("quotes"."status" in ('accepted', 'rejected')) and ("quotes"."reject_reason" is null or "quotes"."status" = 'rejected'))
);
--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "quote_id" uuid;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "quote_milestone_id" uuid;--> statement-breakpoint
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_catalog_item_id_catalog_items_id_fk" FOREIGN KEY ("catalog_item_id") REFERENCES "public"."catalog_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_tax_rate_id_tax_rates_id_fk" FOREIGN KEY ("tax_rate_id") REFERENCES "public"."tax_rates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_tax_exemption_id_tax_exemptions_id_fk" FOREIGN KEY ("tax_exemption_id") REFERENCES "public"."tax_exemptions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_milestones" ADD CONSTRAINT "quote_milestones_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_revisions" ADD CONSTRAINT "quote_revisions_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_revisions" ADD CONSTRAINT "quote_revisions_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_client_id_client_accounts_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_planned_project_id_planned_projects_id_fk" FOREIGN KEY ("planned_project_id") REFERENCES "public"."planned_projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_bank_account_id_bank_accounts_id_fk" FOREIGN KEY ("bank_account_id") REFERENCES "public"."bank_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_pdf_file_id_files_id_fk" FOREIGN KEY ("pdf_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "quote_lines_position" ON "quote_lines" USING btree ("quote_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_milestones_position" ON "quote_milestones" USING btree ("quote_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_revisions_revision" ON "quote_revisions" USING btree ("quote_id","revision");--> statement-breakpoint
CREATE INDEX "quotes_client" ON "quotes" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "quotes_planned" ON "quotes" USING btree ("planned_project_id");--> statement-breakpoint
CREATE INDEX "quotes_created" ON "quotes" USING btree ("created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "quotes_number" ON "quotes" USING btree ("legal_entity_id","number") WHERE number is not null;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_quote_milestone_id_quote_milestones_id_fk" FOREIGN KEY ("quote_milestone_id") REFERENCES "public"."quote_milestones"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invoices_quote" ON "invoices" USING btree ("quote_id");--> statement-breakpoint
CREATE INDEX "invoices_quote_milestone" ON "invoices" USING btree ("quote_milestone_id");--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_quote_milestone" CHECK ("invoices"."quote_milestone_id" is null or "invoices"."quote_id" is not null);