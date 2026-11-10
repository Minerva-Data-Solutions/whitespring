CREATE TABLE "proposal_edits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proposal_id" uuid NOT NULL,
	"edited_by" text NOT NULL,
	"step" integer NOT NULL,
	"field" text NOT NULL,
	"before" text,
	"after" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"reason" text NOT NULL,
	"proposed_by" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"required" text[] NOT NULL,
	"project_id" uuid,
	"operations" jsonb NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"decision_comment" text,
	"failed_step" integer,
	"expires_at" timestamp with time zone NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposals_status" CHECK ("proposals"."status" in ('pending', 'executing', 'approved', 'rejected', 'failed', 'expired')),
	CONSTRAINT "proposals_decided" CHECK ("proposals"."status" in ('pending', 'expired') or ("proposals"."decided_by" is not null and "proposals"."decided_at" is not null)),
	CONSTRAINT "proposals_rejected_comment" CHECK ("proposals"."status" <> 'rejected' or "proposals"."decision_comment" is not null),
	CONSTRAINT "proposals_failed_step" CHECK (("proposals"."status" = 'failed') = ("proposals"."failed_step" is not null))
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "agent_owner_id" text;--> statement-breakpoint
ALTER TABLE "proposal_edits" ADD CONSTRAINT "proposal_edits_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal_edits" ADD CONSTRAINT "proposal_edits_edited_by_user_id_fk" FOREIGN KEY ("edited_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_proposed_by_user_id_fk" FOREIGN KEY ("proposed_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "proposal_edits_proposal" ON "proposal_edits" USING btree ("proposal_id","created_at");--> statement-breakpoint
CREATE INDEX "proposals_status" ON "proposals" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "proposals_proposed_by" ON "proposals" USING btree ("proposed_by","created_at");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_agent_owner_id_user_id_fk" FOREIGN KEY ("agent_owner_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Existing agents: the person who issued their first token is told about their proposals (null = the admins).
UPDATE "user" u SET agent_owner_id = (
  SELECT t.created_by FROM api_tokens t WHERE t.user_id = u.id ORDER BY t.created_at ASC LIMIT 1
) WHERE u.kind = 'agent' AND u.agent_owner_id IS NULL;
--> statement-breakpoint
CREATE FUNCTION proposal_edits_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'proposal_edits are append-only' USING ERRCODE = 'restrict_violation';
END $$;
--> statement-breakpoint
CREATE TRIGGER proposal_edits_no_change BEFORE UPDATE OR DELETE ON "proposal_edits" FOR EACH ROW EXECUTE FUNCTION proposal_edits_append_only();
