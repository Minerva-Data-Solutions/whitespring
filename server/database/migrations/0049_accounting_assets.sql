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
ALTER TABLE "number_series" DROP CONSTRAINT "number_series_kind";--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "asset_proration" text DEFAULT 'daily' NOT NULL;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "asset_suggest_threshold" numeric(14, 2);--> statement-breakpoint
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
