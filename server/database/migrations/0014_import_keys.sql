CREATE TABLE "import_keys" (
	"entity_type" text NOT NULL,
	"external_key" text NOT NULL,
	"resource_id" uuid NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_keys_entity_type_external_key_pk" PRIMARY KEY("entity_type","external_key")
);
--> statement-breakpoint
ALTER TABLE "import_keys" ADD CONSTRAINT "import_keys_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;