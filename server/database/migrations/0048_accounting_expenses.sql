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
ALTER TABLE "legal_entities" ADD COLUMN "expenses_closed_until" date;--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_default_category_id_expense_categories_id_fk" FOREIGN KEY ("default_category_id") REFERENCES "public"."expense_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_default_withholding_type_id_withholding_types_id_fk" FOREIGN KEY ("default_withholding_type_id") REFERENCES "public"."withholding_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withholding_types" ADD CONSTRAINT "withholding_types_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "suppliers_name" ON "suppliers" USING btree ("name");--> statement-breakpoint
CREATE INDEX "suppliers_tax_id" ON "suppliers" USING btree (upper(regexp_replace("tax_id", '[^A-Za-z0-9]', '', 'g')));--> statement-breakpoint
CREATE INDEX "withholding_types_entity" ON "withholding_types" USING btree ("legal_entity_id");--> statement-breakpoint
ALTER TABLE "number_series" ADD CONSTRAINT "number_series_kind" CHECK ("number_series"."kind" in ('invoice', 'credit_note', 'quote', 'expense'));--> statement-breakpoint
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
ON CONFLICT DO NOTHING;
