CREATE TABLE "asset_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"kind" text DEFAULT 'tangible' NOT NULL,
	"default_life_months" integer NOT NULL,
	"min_years" integer,
	"max_years" integer,
	"position" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "asset_categories_kind" CHECK ("asset_categories"."kind" in ('tangible', 'intangible')),
	CONSTRAINT "asset_categories_life" CHECK ("asset_categories"."default_life_months" between 1 and 1200),
	CONSTRAINT "asset_categories_years" CHECK (("asset_categories"."min_years" is null or "asset_categories"."min_years" between 1 and 100) and ("asset_categories"."max_years" is null or "asset_categories"."max_years" between 1 and 100) and ("asset_categories"."min_years" is null or "asset_categories"."max_years" is null or "asset_categories"."min_years" <= "asset_categories"."max_years"))
);
--> statement-breakpoint
CREATE TABLE "asset_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"asset_id" uuid NOT NULL,
	"effective_month" date NOT NULL,
	"life_months" integer NOT NULL,
	"residual_value" numeric(14, 2) NOT NULL,
	"reason" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "asset_revisions_first_day" CHECK (extract(day from "asset_revisions"."effective_month") = 1),
	CONSTRAINT "asset_revisions_life" CHECK ("asset_revisions"."life_months" between 1 and 1200),
	CONSTRAINT "asset_revisions_residual" CHECK ("asset_revisions"."residual_value" >= 0)
);
--> statement-breakpoint
CREATE TABLE "assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"inventory_number" text NOT NULL,
	"name" text NOT NULL,
	"category_id" uuid NOT NULL,
	"expense_id" uuid,
	"acquired_on" date NOT NULL,
	"in_service_on" date NOT NULL,
	"cost" numeric(14, 2) NOT NULL,
	"residual_value" numeric(14, 2) DEFAULT '0' NOT NULL,
	"life_months" integer NOT NULL,
	"opening_accumulated" numeric(14, 2),
	"opening_as_of" date,
	"assigned_user_id" text,
	"serial_number" text,
	"location" text,
	"notes" text,
	"investment_good" boolean DEFAULT false NOT NULL,
	"regularization_until" date,
	"disposed_on" date,
	"disposal_kind" text,
	"disposal_proceeds" numeric(14, 2),
	"disposal_invoice_id" uuid,
	"disposal_notes" text,
	"disposed_by" text,
	"archived_at" timestamp with time zone,
	"archived_by" text,
	"archive_reason" text,
	"created_by" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assets_cost" CHECK ("assets"."cost" > 0),
	CONSTRAINT "assets_residual" CHECK ("assets"."residual_value" >= 0 and "assets"."residual_value" < "assets"."cost"),
	CONSTRAINT "assets_life" CHECK ("assets"."life_months" between 1 and 1200),
	CONSTRAINT "assets_opening" CHECK (("assets"."opening_accumulated" is null) = ("assets"."opening_as_of" is null) and ("assets"."opening_accumulated" is null or ("assets"."opening_accumulated" >= 0 and "assets"."opening_accumulated" <= "assets"."cost" - "assets"."residual_value" and "assets"."opening_as_of" >= "assets"."in_service_on"))),
	CONSTRAINT "assets_disposal" CHECK (("assets"."disposed_on" is null) = ("assets"."disposal_kind" is null) and ("assets"."disposed_on" is null) = ("assets"."disposed_by" is null) and ("assets"."disposed_on" is not null or ("assets"."disposal_proceeds" is null and "assets"."disposal_invoice_id" is null and "assets"."disposal_notes" is null))),
	CONSTRAINT "assets_disposal_kind" CHECK ("assets"."disposal_kind" is null or "assets"."disposal_kind" in ('sale', 'scrap', 'loss', 'donation')),
	CONSTRAINT "assets_disposal_proceeds" CHECK ("assets"."disposal_proceeds" is null or "assets"."disposal_proceeds" >= 0),
	CONSTRAINT "assets_archived" CHECK (("assets"."archived_at" is null) = ("assets"."archived_by" is null) and ("assets"."archived_at" is null or "assets"."archive_reason" is not null))
);
--> statement-breakpoint
ALTER TABLE "number_series" DROP CONSTRAINT "number_series_kind";--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "asset_proration" text DEFAULT 'daily' NOT NULL;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "asset_suggest_threshold" numeric(14, 2);--> statement-breakpoint
ALTER TABLE "asset_revisions" ADD CONSTRAINT "asset_revisions_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_revisions" ADD CONSTRAINT "asset_revisions_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_category_id_asset_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."asset_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_expense_id_expenses_id_fk" FOREIGN KEY ("expense_id") REFERENCES "public"."expenses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_assigned_user_id_user_id_fk" FOREIGN KEY ("assigned_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_disposal_invoice_id_invoices_id_fk" FOREIGN KEY ("disposal_invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_disposed_by_user_id_fk" FOREIGN KEY ("disposed_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_archived_by_user_id_fk" FOREIGN KEY ("archived_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "asset_revisions_month" ON "asset_revisions" USING btree ("asset_id","effective_month");--> statement-breakpoint
CREATE UNIQUE INDEX "assets_inventory_number" ON "assets" USING btree ("legal_entity_id","inventory_number");--> statement-breakpoint
CREATE INDEX "assets_category" ON "assets" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "assets_expense" ON "assets" USING btree ("expense_id");--> statement-breakpoint
CREATE INDEX "assets_assigned_user" ON "assets" USING btree ("assigned_user_id");--> statement-breakpoint
CREATE INDEX "assets_created" ON "assets" USING btree ("created_at","id");--> statement-breakpoint
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_asset_proration" CHECK ("legal_entities"."asset_proration" in ('daily', 'whole_month'));--> statement-breakpoint
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_asset_suggest_threshold" CHECK ("legal_entities"."asset_suggest_threshold" is null or "legal_entities"."asset_suggest_threshold" > 0);--> statement-breakpoint
ALTER TABLE "number_series" ADD CONSTRAINT "number_series_kind" CHECK ("number_series"."kind" in ('invoice', 'credit_note', 'quote', 'expense', 'asset'));--> statement-breakpoint
-- The initial asset categories (accounting-assets, spec «Categories d'actiu»): generic, editable data, nothing of a
-- country and no ranges (each installation sets its own).
INSERT INTO "asset_categories" ("name", "kind", "default_life_months", "position") VALUES
('Equips informàtics', 'tangible', 48, 1), ('Programari', 'intangible', 60, 2), ('Mobiliari', 'tangible', 72, 3),
('Instal·lacions', 'tangible', 96, 4), ('Vehicles', 'tangible', 72, 5), ('Altres', 'tangible', 60, 6);--> statement-breakpoint
-- Every existing issuing company gets its asset inventory series (accounting-assets): A-0001, never restarts.
INSERT INTO "number_series" ("legal_entity_id", "kind", "pattern", "reset_yearly")
SELECT e."id", 'asset', 'A-{N:4}', false FROM "legal_entities" e
ON CONFLICT DO NOTHING;
