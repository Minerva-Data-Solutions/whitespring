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
CREATE TABLE "catalog_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"unit" text NOT NULL,
	"unit_price" numeric(12, 2),
	"currency" char(3) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_items_unit" CHECK ("catalog_items"."unit" in ('hour', 'day', 'month', 'unit')),
	CONSTRAINT "catalog_items_price" CHECK ("catalog_items"."unit_price" is null or "catalog_items"."unit_price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "invoice_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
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
	CONSTRAINT "invoice_lines_unit" CHECK ("invoice_lines"."unit" in ('hour', 'day', 'month', 'unit')),
	CONSTRAINT "invoice_lines_discount" CHECK ("invoice_lines"."discount_percent" is null or "invoice_lines"."discount_percent" between 0 and 100),
	CONSTRAINT "invoice_lines_one_tax" CHECK ("invoice_lines"."tax_rate_id" is null or "invoice_lines"."tax_exemption_id" is null),
	CONSTRAINT "invoice_lines_tax_percent" CHECK (("invoice_lines"."tax_rate_id" is null) = ("invoice_lines"."tax_percent" is null))
);
--> statement-breakpoint
CREATE TABLE "invoice_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"paid_on" date NOT NULL,
	"amount" numeric(16, 2) NOT NULL,
	"method" text NOT NULL,
	"bank_account_id" uuid,
	"note" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoice_payments_amount" CHECK ("invoice_payments"."amount" > 0),
	CONSTRAINT "invoice_payments_method" CHECK ("invoice_payments"."method" in ('transfer', 'card', 'cash', 'direct_debit', 'other'))
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"kind" text DEFAULT 'invoice' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"currency" char(3) NOT NULL,
	"issue_date" date,
	"operation_date" date,
	"due_date" date,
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
	"number" text,
	"issued_at" timestamp with time zone,
	"issued_by" text,
	"issuer_snapshot" jsonb,
	"client_snapshot" jsonb,
	"rectifies_invoice_id" uuid,
	"rectify_reason" text,
	"pdf_file_id" uuid,
	"sent_at" timestamp with time zone,
	"sent_to" text[],
	"sent_via" text,
	"quote_id" uuid,
	"quote_milestone_id" uuid,
	"month_close_id" uuid,
	"created_by" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoices_kind" CHECK ("invoices"."kind" in ('invoice', 'credit_note')),
	CONSTRAINT "invoices_status" CHECK ("invoices"."status" in ('draft', 'issued', 'cancelled')),
	CONSTRAINT "invoices_discount" CHECK (("invoices"."discount_kind" is null) = ("invoices"."discount_value" is null) and ("invoices"."discount_kind" is null or "invoices"."discount_kind" in ('percent', 'amount'))),
	CONSTRAINT "invoices_discount_value" CHECK ("invoices"."discount_value" is null or ("invoices"."discount_value" >= 0 and ("invoices"."discount_kind" <> 'percent' or "invoices"."discount_value" <= 100))),
	CONSTRAINT "invoices_second_locale" CHECK ("invoices"."second_locale" is null or "invoices"."second_locale" in ('es', 'en')),
	CONSTRAINT "invoices_total_complete" CHECK (("invoices"."tax_total" is null) = ("invoices"."total" is null)),
	CONSTRAINT "invoices_number_issued" CHECK (("invoices"."number" is null) = ("invoices"."status" = 'draft')),
	CONSTRAINT "invoices_issued_frozen" CHECK ("invoices"."status" = 'draft' or ("invoices"."issue_date" is not null and "invoices"."issued_at" is not null and "invoices"."issued_by" is not null and "invoices"."issuer_snapshot" is not null and "invoices"."client_snapshot" is not null and "invoices"."total" is not null)),
	CONSTRAINT "invoices_credit_note" CHECK (("invoices"."kind" = 'credit_note') = ("invoices"."rectifies_invoice_id" is not null) and ("invoices"."kind" <> 'credit_note' or "invoices"."rectify_reason" is not null)),
	CONSTRAINT "invoices_cancelled_invoice" CHECK ("invoices"."status" <> 'cancelled' or "invoices"."kind" = 'invoice'),
	CONSTRAINT "invoices_pdf_issued" CHECK ("invoices"."pdf_file_id" is null or "invoices"."status" <> 'draft'),
	CONSTRAINT "invoices_sent" CHECK (("invoices"."sent_at" is null) = ("invoices"."sent_via" is null) and ("invoices"."sent_at" is null or ("invoices"."status" <> 'draft' and "invoices"."sent_to" is not null and "invoices"."sent_via" in ('email', 'manual')))),
	CONSTRAINT "invoices_quote_milestone" CHECK ("invoices"."quote_milestone_id" is null or "invoices"."quote_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "number_series" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"pattern" text NOT NULL,
	"next_number" integer DEFAULT 1 NOT NULL,
	"reset_yearly" boolean DEFAULT false NOT NULL,
	"last_year" integer,
	"issued_count" integer DEFAULT 0 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "number_series_next_number" CHECK ("number_series"."next_number" >= 1),
	CONSTRAINT "number_series_kind" CHECK ("number_series"."kind" in ('invoice', 'credit_note', 'quote'))
);
--> statement-breakpoint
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
CREATE TABLE "tax_exemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"legal_text" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tax_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"name" text NOT NULL,
	"percent" numeric(6, 3) NOT NULL,
	"valid_from" date,
	"valid_to" date,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tax_rates_percent" CHECK ("tax_rates"."percent" >= 0 and "tax_rates"."percent" <= 100),
	CONSTRAINT "tax_rates_period" CHECK ("tax_rates"."valid_to" is null or "tax_rates"."valid_from" is null or "tax_rates"."valid_to" >= "tax_rates"."valid_from")
);
--> statement-breakpoint
CREATE TABLE "upload_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_type" text NOT NULL,
	"owner_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "upload_links_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "upload_links_owner_type" CHECK ("upload_links"."owner_type" in ('planned_project')),
	CONSTRAINT "upload_links_expiry" CHECK ("upload_links"."expires_at" > "upload_links"."created_at")
);
--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "cc" text;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "attachment_file_id" uuid;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "attachment_name" text;--> statement-breakpoint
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
ALTER TABLE "legal_entities" ADD COLUMN "default_tax_rate_id" uuid;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "foreign_exemption_id" uuid;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "address_line1" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "address_line2" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "postal_code" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "region" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "country" char(2);--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "is_business" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "billing_email" text;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "due_days" integer;--> statement-breakpoint
ALTER TABLE "month_closes" ADD COLUMN "invoice_id" uuid;--> statement-breakpoint
ALTER TABLE "bank_accounts" ADD CONSTRAINT "bank_accounts_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_catalog_item_id_catalog_items_id_fk" FOREIGN KEY ("catalog_item_id") REFERENCES "public"."catalog_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_tax_rate_id_tax_rates_id_fk" FOREIGN KEY ("tax_rate_id") REFERENCES "public"."tax_rates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_tax_exemption_id_tax_exemptions_id_fk" FOREIGN KEY ("tax_exemption_id") REFERENCES "public"."tax_exemptions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_payments" ADD CONSTRAINT "invoice_payments_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_payments" ADD CONSTRAINT "invoice_payments_bank_account_id_bank_accounts_id_fk" FOREIGN KEY ("bank_account_id") REFERENCES "public"."bank_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_payments" ADD CONSTRAINT "invoice_payments_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_client_id_client_accounts_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_bank_account_id_bank_accounts_id_fk" FOREIGN KEY ("bank_account_id") REFERENCES "public"."bank_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_issued_by_user_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_rectifies_invoice_id_invoices_id_fk" FOREIGN KEY ("rectifies_invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_pdf_file_id_files_id_fk" FOREIGN KEY ("pdf_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_quote_milestone_id_quote_milestones_id_fk" FOREIGN KEY ("quote_milestone_id") REFERENCES "public"."quote_milestones"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_month_close_id_month_closes_id_fk" FOREIGN KEY ("month_close_id") REFERENCES "public"."month_closes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "number_series" ADD CONSTRAINT "number_series_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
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
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_revoked_by_user_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_exemptions" ADD CONSTRAINT "tax_exemptions_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_rates" ADD CONSTRAINT "tax_rates_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "upload_links" ADD CONSTRAINT "upload_links_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bank_accounts_entity" ON "bank_accounts" USING btree ("legal_entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bank_accounts_one_default" ON "bank_accounts" USING btree ("legal_entity_id") WHERE is_default and active;--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_lines_position" ON "invoice_lines" USING btree ("invoice_id","position");--> statement-breakpoint
CREATE INDEX "invoice_payments_invoice" ON "invoice_payments" USING btree ("invoice_id","paid_on");--> statement-breakpoint
CREATE INDEX "invoices_entity" ON "invoices" USING btree ("legal_entity_id");--> statement-breakpoint
CREATE INDEX "invoices_quote" ON "invoices" USING btree ("quote_id");--> statement-breakpoint
CREATE INDEX "invoices_quote_milestone" ON "invoices" USING btree ("quote_milestone_id");--> statement-breakpoint
CREATE INDEX "invoices_month_close" ON "invoices" USING btree ("month_close_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_number" ON "invoices" USING btree ("legal_entity_id","kind","number") WHERE number is not null;--> statement-breakpoint
CREATE INDEX "invoices_rectifies" ON "invoices" USING btree ("rectifies_invoice_id");--> statement-breakpoint
CREATE INDEX "invoices_client" ON "invoices" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "invoices_created" ON "invoices" USING btree ("created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "number_series_entity_kind" ON "number_series" USING btree ("legal_entity_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_lines_position" ON "quote_lines" USING btree ("quote_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_milestones_position" ON "quote_milestones" USING btree ("quote_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_revisions_revision" ON "quote_revisions" USING btree ("quote_id","revision");--> statement-breakpoint
CREATE INDEX "quotes_client" ON "quotes" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "quotes_planned" ON "quotes" USING btree ("planned_project_id");--> statement-breakpoint
CREATE INDEX "quotes_created" ON "quotes" USING btree ("created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "quotes_number" ON "quotes" USING btree ("legal_entity_id","number") WHERE number is not null;--> statement-breakpoint
CREATE INDEX "share_links_resource" ON "share_links" USING btree ("resource_type","resource_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tax_exemptions_code" ON "tax_exemptions" USING btree ("legal_entity_id","code");--> statement-breakpoint
CREATE INDEX "tax_rates_entity" ON "tax_rates" USING btree ("legal_entity_id");--> statement-breakpoint
CREATE INDEX "upload_links_owner" ON "upload_links" USING btree ("owner_type","owner_id","created_at");--> statement-breakpoint
ALTER TABLE "email_outbox" ADD CONSTRAINT "email_outbox_attachment_file_id_files_id_fk" FOREIGN KEY ("attachment_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_logo_file_id_files_id_fk" FOREIGN KEY ("logo_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_default_tax_rate_id_tax_rates_id_fk" FOREIGN KEY ("default_tax_rate_id") REFERENCES "public"."tax_rates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_foreign_exemption_id_tax_exemptions_id_fk" FOREIGN KEY ("foreign_exemption_id") REFERENCES "public"."tax_exemptions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_closes" ADD CONSTRAINT "month_closes_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD CONSTRAINT "email_outbox_attachment" CHECK (("email_outbox"."attachment_file_id" is null) = ("email_outbox"."attachment_name" is null));--> statement-breakpoint
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_accent_color" CHECK ("legal_entities"."accent_color" is null or "legal_entities"."accent_color" ~ '^#[0-9a-fA-F]{6}$');--> statement-breakpoint
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_default_due_days" CHECK ("legal_entities"."default_due_days" between 0 and 365);--> statement-breakpoint
ALTER TABLE "client_accounts" ADD CONSTRAINT "client_accounts_due_days" CHECK ("client_accounts"."due_days" is null or "client_accounts"."due_days" between 0 and 365);--> statement-breakpoint
-- Existing admins keep everything they could do (accounting 14): they get the accounting flag.
UPDATE "internal_memberships" m SET "can_manage_accounting" = true FROM "user" u WHERE u."id" = m."user_id" AND u."role" = 'admin';--> statement-breakpoint
-- Every existing issuing company gets its three series with the default patterns (accounting 07). No tax rate and no
-- exemption reason is created: those are the installation's own configuration.
INSERT INTO "number_series" ("legal_entity_id", "kind", "pattern")
SELECT e."id", s."kind", s."pattern" FROM "legal_entities" e
CROSS JOIN (VALUES ('invoice', 'F-{YYYY}-{N:4}'), ('credit_note', 'R-{YYYY}-{N:4}'), ('quote', 'P-{YYYY}-{N:4}')) AS s("kind", "pattern")
ON CONFLICT DO NOTHING;
