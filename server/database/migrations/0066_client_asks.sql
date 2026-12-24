CREATE TABLE "client_ask_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ask_id" uuid NOT NULL,
	"body" text,
	"created_by" text NOT NULL,
	"submitted_at" timestamp with time zone,
	"withdrawn_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "client_ask_answers_withdrawn_was_sent" CHECK ("client_ask_answers"."withdrawn_at" is null or "client_ask_answers"."submitted_at" is not null),
	CONSTRAINT "client_ask_answers_reviewed_was_sent" CHECK ("client_ask_answers"."reviewed_at" is null or "client_ask_answers"."submitted_at" is not null),
	CONSTRAINT "client_ask_answers_review_has_author" CHECK (("client_ask_answers"."reviewed_at" is null) = ("client_ask_answers"."reviewed_by" is null))
);
--> statement-breakpoint
CREATE TABLE "client_asks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"detail" text,
	"due_date" date,
	"status" text DEFAULT 'draft' NOT NULL,
	"author_id" text NOT NULL,
	"published_at" timestamp with time zone,
	"published_by" text,
	"withdrawn_at" timestamp with time zone,
	"withdrawn_by" text,
	"last_reminded_at" timestamp with time zone,
	"last_reminded_by" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "client_asks_kind" CHECK ("client_asks"."kind" in ('files', 'photos', 'text', 'answer')),
	CONSTRAINT "client_asks_status" CHECK ("client_asks"."status" in ('draft', 'published', 'withdrawn')),
	CONSTRAINT "client_asks_published_has_author" CHECK ("client_asks"."status" = 'draft' or ("client_asks"."published_at" is not null and "client_asks"."published_by" is not null))
);
--> statement-breakpoint
ALTER TABLE "client_documents" ADD COLUMN "ask_answer_id" uuid;--> statement-breakpoint
ALTER TABLE "client_ask_answers" ADD CONSTRAINT "client_ask_answers_ask_id_client_asks_id_fk" FOREIGN KEY ("ask_id") REFERENCES "public"."client_asks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_ask_answers" ADD CONSTRAINT "client_ask_answers_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_ask_answers" ADD CONSTRAINT "client_ask_answers_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_asks" ADD CONSTRAINT "client_asks_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_asks" ADD CONSTRAINT "client_asks_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_asks" ADD CONSTRAINT "client_asks_published_by_user_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_asks" ADD CONSTRAINT "client_asks_withdrawn_by_user_id_fk" FOREIGN KEY ("withdrawn_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_asks" ADD CONSTRAINT "client_asks_last_reminded_by_user_id_fk" FOREIGN KEY ("last_reminded_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_ask_answers_ask" ON "client_ask_answers" USING btree ("ask_id");--> statement-breakpoint
CREATE UNIQUE INDEX "client_ask_answers_one_sent" ON "client_ask_answers" USING btree ("ask_id") WHERE "client_ask_answers"."submitted_at" is not null and "client_ask_answers"."withdrawn_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "client_ask_answers_one_open" ON "client_ask_answers" USING btree ("ask_id","created_by") WHERE "client_ask_answers"."submitted_at" is null;--> statement-breakpoint
CREATE INDEX "client_asks_project" ON "client_asks" USING btree ("project_id","created_at");--> statement-breakpoint
ALTER TABLE "client_documents" ADD CONSTRAINT "client_documents_ask_answer_id_client_ask_answers_id_fk" FOREIGN KEY ("ask_answer_id") REFERENCES "public"."client_ask_answers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_documents_answer" ON "client_documents" USING btree ("ask_answer_id");