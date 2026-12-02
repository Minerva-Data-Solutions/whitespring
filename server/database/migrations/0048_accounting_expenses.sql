CREATE TABLE "expense_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"tax_deductible_percent" numeric(5, 2) DEFAULT '100' NOT NULL,
	"kind" text DEFAULT 'general' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expense_categories_percent" CHECK ("expense_categories"."tax_deductible_percent" >= 0 and "expense_categories"."tax_deductible_percent" <= 100),
	CONSTRAINT "expense_categories_kind" CHECK ("expense_categories"."kind" in ('general', 'entertainment'))
);
--> statement-breakpoint
CREATE TABLE "expense_tax_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expense_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"base" numeric(16, 2) NOT NULL,
	"tax_rate_id" uuid,
	"percent" numeric(6, 3),
	"tax" numeric(16, 2) NOT NULL,
	"regime" text NOT NULL,
	"deductible_percent" numeric(5, 2) NOT NULL,
	"deductible" numeric(16, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expense_tax_lines_regime" CHECK ("expense_tax_lines"."regime" in ('normal', 'reverse_charge', 'exempt', 'not_subject')),
	CONSTRAINT "expense_tax_lines_percent" CHECK ("expense_tax_lines"."percent" is null or "expense_tax_lines"."percent" between 0 and 100),
	CONSTRAINT "expense_tax_lines_deductible_percent" CHECK ("expense_tax_lines"."deductible_percent" between 0 and 100),
	CONSTRAINT "expense_tax_lines_rate" CHECK ("expense_tax_lines"."tax_rate_id" is null or "expense_tax_lines"."percent" is not null),
	CONSTRAINT "expense_tax_lines_no_tax" CHECK ("expense_tax_lines"."regime" not in ('exempt', 'not_subject') or ("expense_tax_lines"."tax" = 0 and "expense_tax_lines"."tax_rate_id" is null))
);
--> statement-breakpoint
CREATE TABLE "expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"register_number" text,
	"supplier_id" uuid,
	"category_id" uuid NOT NULL,
	"description" text,
	"document_kind" text NOT NULL,
	"document_number" text,
	"issue_date" date NOT NULL,
	"operation_date" date,
	"notes" text,
	"currency" char(3) NOT NULL,
	"exchange_rate" numeric(18, 8),
	"rate_source" text,
	"rate_date" date,
	"document_total" numeric(16, 2) NOT NULL,
	"base_total" numeric(16, 2),
	"tax_total" numeric(16, 2),
	"self_assessed_tax" numeric(16, 2),
	"deductible_tax" numeric(16, 2),
	"non_deductible_tax" numeric(16, 2),
	"withholding_amount" numeric(16, 2),
	"total" numeric(16, 2),
	"payable" numeric(16, 2),
	"cost" numeric(16, 2),
	"withholding_type_id" uuid,
	"withholding_percent" numeric(6, 3),
	"withholding_base" numeric(16, 2),
	"status" text DEFAULT 'recorded' NOT NULL,
	"needs_review" boolean DEFAULT false NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"archived_by" text,
	"archive_reason" text,
	"due_date" date,
	"paid_on" date,
	"payment_method" text,
	"bank_account_id" uuid,
	"charged_amount" numeric(16, 2),
	"project_id" uuid,
	"rebillable" boolean DEFAULT false NOT NULL,
	"direct_cost_id" uuid,
	"recurring_expense_id" uuid,
	"renewal_date" date,
	"created_by" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expenses_status" CHECK ("expenses"."status" in ('to_confirm', 'recorded')),
	CONSTRAINT "expenses_register_recorded" CHECK (("expenses"."register_number" is not null) = ("expenses"."status" = 'recorded')),
	CONSTRAINT "expenses_document_kind" CHECK ("expenses"."document_kind" in ('full', 'simplified_qualified', 'simplified', 'ticket', 'none')),
	CONSTRAINT "expenses_rate" CHECK ("expenses"."exchange_rate" is null or "expenses"."exchange_rate" > 0),
	CONSTRAINT "expenses_rate_source" CHECK ("expenses"."rate_source" is null or "expenses"."rate_source" in ('ecb', 'central_bank', 'customs', 'bank', 'manual')),
	CONSTRAINT "expenses_totals_known" CHECK (("expenses"."base_total" is null) = ("expenses"."total" is null) and ("expenses"."total" is null) = ("expenses"."payable" is null) and ("expenses"."payable" is null) = ("expenses"."cost" is null) and ("expenses"."cost" is null) = ("expenses"."tax_total" is null) and ("expenses"."tax_total" is null) = ("expenses"."self_assessed_tax" is null) and ("expenses"."self_assessed_tax" is null) = ("expenses"."deductible_tax" is null) and ("expenses"."deductible_tax" is null) = ("expenses"."non_deductible_tax" is null) and ("expenses"."non_deductible_tax" is null) = ("expenses"."withholding_amount" is null)),
	CONSTRAINT "expenses_withholding" CHECK (("expenses"."withholding_type_id" is null) = ("expenses"."withholding_percent" is null) and ("expenses"."withholding_percent" is null) = ("expenses"."withholding_base" is null) and ("expenses"."withholding_percent" is null or "expenses"."withholding_percent" between 0 and 100)),
	CONSTRAINT "expenses_reviewed" CHECK (("expenses"."reviewed_at" is null) = ("expenses"."reviewed_by" is null)),
	CONSTRAINT "expenses_archived" CHECK (("expenses"."archived_at" is null) = ("expenses"."archived_by" is null) and ("expenses"."archived_at" is null or "expenses"."archive_reason" is not null)),
	CONSTRAINT "expenses_paid" CHECK (("expenses"."paid_on" is null) = ("expenses"."payment_method" is null) and ("expenses"."paid_on" is not null or ("expenses"."bank_account_id" is null and "expenses"."charged_amount" is null))),
	CONSTRAINT "expenses_payment_method" CHECK ("expenses"."payment_method" is null or "expenses"."payment_method" in ('transfer', 'card', 'cash', 'direct_debit', 'other'))
);
--> statement-breakpoint
CREATE TABLE "suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"legal_name" text,
	"tax_id" text,
	"country" char(2),
	"address_line1" text,
	"address_line2" text,
	"postal_code" text,
	"city" text,
	"region" text,
	"email" text,
	"phone" text,
	"default_category_id" uuid,
	"default_withholding_type_id" uuid,
	"notes" text,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "withholding_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"percent" numeric(6, 3) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "withholding_types_percent" CHECK ("withholding_types"."percent" >= 0 and "withholding_types"."percent" <= 100),
	CONSTRAINT "withholding_types_kind" CHECK ("withholding_types"."kind" in ('professional', 'rent', 'non_resident', 'other'))
);
--> statement-breakpoint
ALTER TABLE "number_series" DROP CONSTRAINT "number_series_kind";--> statement-breakpoint
ALTER TABLE "upload_links" DROP CONSTRAINT "upload_links_owner_type";--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "expenses_closed_until" date;--> statement-breakpoint
ALTER TABLE "direct_costs" ADD COLUMN "expense_id" uuid;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "origin" text;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "detached_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "detached_by" text;--> statement-breakpoint
ALTER TABLE "expense_tax_lines" ADD CONSTRAINT "expense_tax_lines_expense_id_expenses_id_fk" FOREIGN KEY ("expense_id") REFERENCES "public"."expenses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_tax_lines" ADD CONSTRAINT "expense_tax_lines_tax_rate_id_tax_rates_id_fk" FOREIGN KEY ("tax_rate_id") REFERENCES "public"."tax_rates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_category_id_expense_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."expense_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_withholding_type_id_withholding_types_id_fk" FOREIGN KEY ("withholding_type_id") REFERENCES "public"."withholding_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_archived_by_user_id_fk" FOREIGN KEY ("archived_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_bank_account_id_bank_accounts_id_fk" FOREIGN KEY ("bank_account_id") REFERENCES "public"."bank_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_direct_cost_id_direct_costs_id_fk" FOREIGN KEY ("direct_cost_id") REFERENCES "public"."direct_costs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_default_category_id_expense_categories_id_fk" FOREIGN KEY ("default_category_id") REFERENCES "public"."expense_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_default_withholding_type_id_withholding_types_id_fk" FOREIGN KEY ("default_withholding_type_id") REFERENCES "public"."withholding_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withholding_types" ADD CONSTRAINT "withholding_types_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "expense_tax_lines_position" ON "expense_tax_lines" USING btree ("expense_id","position");--> statement-breakpoint
CREATE INDEX "expenses_entity" ON "expenses" USING btree ("legal_entity_id","issue_date");--> statement-breakpoint
CREATE INDEX "expenses_supplier" ON "expenses" USING btree ("supplier_id");--> statement-breakpoint
CREATE INDEX "expenses_category" ON "expenses" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "expenses_created" ON "expenses" USING btree ("created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "expenses_register_number" ON "expenses" USING btree ("legal_entity_id","register_number") WHERE register_number is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "expenses_duplicate" ON "expenses" USING btree ("legal_entity_id","supplier_id",lower("document_number")) WHERE supplier_id is not null and document_number is not null and archived_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "expenses_recurring_date" ON "expenses" USING btree ("recurring_expense_id","renewal_date") WHERE recurring_expense_id is not null;--> statement-breakpoint
CREATE INDEX "suppliers_name" ON "suppliers" USING btree ("name");--> statement-breakpoint
CREATE INDEX "suppliers_tax_id" ON "suppliers" USING btree (upper(regexp_replace("tax_id", '[^A-Za-z0-9]', '', 'g')));--> statement-breakpoint
CREATE INDEX "withholding_types_entity" ON "withholding_types" USING btree ("legal_entity_id");--> statement-breakpoint
ALTER TABLE "direct_costs" ADD CONSTRAINT "direct_costs_expense_id_expenses_id_fk" FOREIGN KEY ("expense_id") REFERENCES "public"."expenses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_detached_by_user_id_fk" FOREIGN KEY ("detached_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "direct_costs_expense" ON "direct_costs" USING btree ("expense_id") WHERE expense_id is not null and deleted_at is null;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_origin" CHECK ("files"."origin" in ('photo', 'scan', 'electronic_original'));--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_detached" CHECK (("files"."detached_at" is null) = ("files"."detached_by" is null));--> statement-breakpoint
ALTER TABLE "number_series" ADD CONSTRAINT "number_series_kind" CHECK ("number_series"."kind" in ('invoice', 'credit_note', 'quote', 'expense'));--> statement-breakpoint
ALTER TABLE "upload_links" ADD CONSTRAINT "upload_links_owner_type" CHECK ("upload_links"."owner_type" in ('planned_project', 'expense'));--> statement-breakpoint
CREATE TABLE "recurring_expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"supplier_id" uuid,
	"category_id" uuid NOT NULL,
	"description" text,
	"document_kind" text NOT NULL,
	"currency" char(3) NOT NULL,
	"lines" jsonb NOT NULL,
	"withholding_type_id" uuid,
	"estimated_total" numeric(16, 2) NOT NULL,
	"period_unit" text NOT NULL,
	"every" integer DEFAULT 1 NOT NULL,
	"anchor_day" integer NOT NULL,
	"next_on" date NOT NULL,
	"notice_days" integer DEFAULT 3 NOT NULL,
	"project_id" uuid,
	"rebillable" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_expenses_period_unit" CHECK ("recurring_expenses"."period_unit" in ('month', 'quarter', 'year')),
	CONSTRAINT "recurring_expenses_every" CHECK ("recurring_expenses"."every" between 1 and 24),
	CONSTRAINT "recurring_expenses_anchor_day" CHECK ("recurring_expenses"."anchor_day" between 1 and 31),
	CONSTRAINT "recurring_expenses_notice_days" CHECK ("recurring_expenses"."notice_days" between 0 and 30),
	CONSTRAINT "recurring_expenses_document_kind" CHECK ("recurring_expenses"."document_kind" in ('full', 'simplified_qualified', 'simplified', 'ticket', 'none')),
	CONSTRAINT "recurring_expenses_rebillable" CHECK (not "recurring_expenses"."rebillable" or "recurring_expenses"."project_id" is not null)
);
--> statement-breakpoint
ALTER TABLE "recurring_expenses" ADD CONSTRAINT "recurring_expenses_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_expenses" ADD CONSTRAINT "recurring_expenses_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_expenses" ADD CONSTRAINT "recurring_expenses_category_id_expense_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."expense_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_expenses" ADD CONSTRAINT "recurring_expenses_withholding_type_id_withholding_types_id_fk" FOREIGN KEY ("withholding_type_id") REFERENCES "public"."withholding_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_expenses" ADD CONSTRAINT "recurring_expenses_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_expenses" ADD CONSTRAINT "recurring_expenses_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recurring_expenses_next" ON "recurring_expenses" USING btree ("next_on") WHERE active;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_recurring_expense_id_recurring_expenses_id_fk" FOREIGN KEY ("recurring_expense_id") REFERENCES "public"."recurring_expenses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- The initial expense categories (accounting 16, preg. 12): generic, editable data, nothing of a country. Client
-- attentions are `entertainment` with 0 % of the tax deductible by default; the rest, 100 %.
INSERT INTO "expense_categories" ("name", "kind", "tax_deductible_percent", "position") VALUES
('Lloguer', 'general', 100, 1), ('Subministraments', 'general', 100, 2), ('Telecomunicacions', 'general', 100, 3),
('Programari i subscripcions', 'general', 100, 4), ('Material d''oficina', 'general', 100, 5), ('Equips informàtics', 'general', 100, 6),
('Serveis professionals', 'general', 100, 7), ('Assegurances', 'general', 100, 8), ('Comissions bancàries', 'general', 100, 9),
('Impostos i taxes', 'general', 100, 10), ('Publicitat', 'general', 100, 11), ('Formació', 'general', 100, 12),
('Desplaçaments i vehicle', 'general', 100, 13), ('Dietes de viatge', 'general', 100, 14), ('Atencions a clients', 'entertainment', 0, 15),
('Altres', 'general', 100, 16);--> statement-breakpoint
-- Every existing issuing company gets its expense register series (accounting-expenses): restarts every year.
INSERT INTO "number_series" ("legal_entity_id", "kind", "pattern", "reset_yearly")
SELECT e."id", 'expense', 'D-{YYYY}-{N:4}', true FROM "legal_entities" e
ON CONFLICT DO NOTHING;--> statement-breakpoint
-- A renewal is identified by its own date (`renewal_date`), not the expense's `issue_date`, which can be edited: rows
-- made before the column existed take their issue date (local databases with an earlier 0048; none in production).
UPDATE "expenses" SET "renewal_date" = "issue_date" WHERE "recurring_expense_id" IS NOT NULL AND "renewal_date" IS NULL;
