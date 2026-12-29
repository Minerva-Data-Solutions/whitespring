CREATE TABLE "well_done_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"author_id" text NOT NULL,
	"recipient_id" text,
	"project_id" uuid,
	"body" text NOT NULL,
	"discarded_at" timestamp with time zone,
	"withdrawn_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "well_done_cards_about" CHECK ("well_done_cards"."recipient_id" is not null or "well_done_cards"."project_id" is not null),
	CONSTRAINT "well_done_cards_not_oneself" CHECK ("well_done_cards"."recipient_id" is distinct from "well_done_cards"."author_id"),
	CONSTRAINT "well_done_cards_body" CHECK (length(body) between 1 and 280),
	CONSTRAINT "well_done_cards_discarded" CHECK ("well_done_cards"."discarded_at" is null or "well_done_cards"."recipient_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "well_done_hangs" (
	"card_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"shared" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "well_done_hangs_card_id_user_id_pk" PRIMARY KEY("card_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "well_done_cards" ADD CONSTRAINT "well_done_cards_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "well_done_cards" ADD CONSTRAINT "well_done_cards_recipient_id_user_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "well_done_cards" ADD CONSTRAINT "well_done_cards_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "well_done_hangs" ADD CONSTRAINT "well_done_hangs_card_id_well_done_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."well_done_cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "well_done_hangs" ADD CONSTRAINT "well_done_hangs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "well_done_cards_recipient" ON "well_done_cards" USING btree ("recipient_id","created_at");--> statement-breakpoint
CREATE INDEX "well_done_cards_author" ON "well_done_cards" USING btree ("author_id","created_at");--> statement-breakpoint
CREATE INDEX "well_done_cards_project" ON "well_done_cards" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE INDEX "well_done_hangs_user" ON "well_done_hangs" USING btree ("user_id");