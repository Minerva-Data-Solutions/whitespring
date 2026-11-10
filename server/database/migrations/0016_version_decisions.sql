CREATE TABLE "version_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"decision" text NOT NULL,
	"comment_id" uuid,
	"decided_by" text NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "version_decisions_decision" CHECK ("version_decisions"."decision" in ('approved', 'changes_requested')),
	CONSTRAINT "version_decisions_comment" CHECK ("version_decisions"."decision" = 'approved' or "version_decisions"."comment_id" is not null)
);
--> statement-breakpoint
ALTER TABLE "version_decisions" ADD CONSTRAINT "version_decisions_version_id_deliverable_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."deliverable_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "version_decisions" ADD CONSTRAINT "version_decisions_comment_id_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "version_decisions" ADD CONSTRAINT "version_decisions_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "version_decisions_version" ON "version_decisions" USING btree ("version_id","decided_at");--> statement-breakpoint
CREATE FUNCTION version_decisions_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'version_decisions are append-only' USING ERRCODE = 'restrict_violation';
END $$;
--> statement-breakpoint
CREATE TRIGGER version_decisions_no_change BEFORE UPDATE OR DELETE ON "version_decisions" FOR EACH ROW EXECUTE FUNCTION version_decisions_append_only();
