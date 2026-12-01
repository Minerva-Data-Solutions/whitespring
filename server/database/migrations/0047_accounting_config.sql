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
ALTER TABLE "legal_entities" ADD COLUMN "default_tax_rate_id" uuid;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "foreign_exemption_id" uuid;--> statement-breakpoint
ALTER TABLE "number_series" ADD CONSTRAINT "number_series_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_exemptions" ADD CONSTRAINT "tax_exemptions_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_rates" ADD CONSTRAINT "tax_rates_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "number_series_entity_kind" ON "number_series" USING btree ("legal_entity_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "tax_exemptions_code" ON "tax_exemptions" USING btree ("legal_entity_id","code");--> statement-breakpoint
CREATE INDEX "tax_rates_entity" ON "tax_rates" USING btree ("legal_entity_id");--> statement-breakpoint
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_default_tax_rate_id_tax_rates_id_fk" FOREIGN KEY ("default_tax_rate_id") REFERENCES "public"."tax_rates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_foreign_exemption_id_tax_exemptions_id_fk" FOREIGN KEY ("foreign_exemption_id") REFERENCES "public"."tax_exemptions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Every existing issuing company gets its three series with the default patterns (accounting 07). No tax rate and no
-- exemption reason is created: those are the installation's own configuration.
INSERT INTO "number_series" ("legal_entity_id", "kind", "pattern")
SELECT e."id", s."kind", s."pattern" FROM "legal_entities" e
CROSS JOIN (VALUES ('invoice', 'F-{YYYY}-{N:4}'), ('credit_note', 'R-{YYYY}-{N:4}'), ('quote', 'P-{YYYY}-{N:4}')) AS s("kind", "pattern")
ON CONFLICT DO NOTHING;
