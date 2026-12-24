CREATE TABLE "comment_deliveries" (
	"comment_id" uuid PRIMARY KEY NOT NULL,
	"reader_ids" text[] NOT NULL,
	"delivered_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "portal_publication_items" (
	"publication_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"resource_id" uuid NOT NULL,
	"snapshot" jsonb NOT NULL,
	CONSTRAINT "portal_publication_items_publication_id_kind_resource_id_pk" PRIMARY KEY("publication_id","kind","resource_id")
);
--> statement-breakpoint
CREATE TABLE "portal_publications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"published_by" text NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reader_ids" text[] NOT NULL,
	"notified_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "milestones" ADD COLUMN "share_draft" boolean;--> statement-breakpoint
ALTER TABLE "milestones" ADD COLUMN "share_draft_by" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "portal_opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "portal_opened_by" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "client_contact_id" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "published_contact_id" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "client_info_by" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "client_info_revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "comment_deliveries" ADD CONSTRAINT "comment_deliveries_comment_id_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_publication_items" ADD CONSTRAINT "portal_publication_items_publication_id_portal_publications_id_fk" FOREIGN KEY ("publication_id") REFERENCES "public"."portal_publications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_publications" ADD CONSTRAINT "portal_publications_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_publications" ADD CONSTRAINT "portal_publications_published_by_user_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "portal_publications_project" ON "portal_publications" USING btree ("project_id","published_at");--> statement-breakpoint
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_share_draft_by_user_id_fk" FOREIGN KEY ("share_draft_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_portal_opened_by_user_id_fk" FOREIGN KEY ("portal_opened_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_client_contact_id_user_id_fk" FOREIGN KEY ("client_contact_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_published_contact_id_user_id_fk" FOREIGN KEY ("published_contact_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_client_info_by_user_id_fk" FOREIGN KEY ("client_info_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- What was published stays as it was: rows are never removed, and only the moment of the notice may be filled in later.
CREATE FUNCTION portal_publications_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'portal_publications' AND to_jsonb(NEW) - 'notified_at' = to_jsonb(OLD) - 'notified_at' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'portal publications are append-only' USING ERRCODE = 'restrict_violation';
END $$;
--> statement-breakpoint
CREATE TRIGGER portal_publications_append_only BEFORE UPDATE OR DELETE ON portal_publications
  FOR EACH ROW EXECUTE FUNCTION portal_publications_append_only();
--> statement-breakpoint
CREATE TRIGGER portal_publication_items_append_only BEFORE UPDATE OR DELETE ON portal_publication_items
  FOR EACH ROW EXECUTE FUNCTION portal_publications_append_only();
--> statement-breakpoint
-- A portal that is on, or has shown something, counts as opened: off now means paused, not «never opened».
UPDATE projects p SET portal_opened_at = coalesce(p.published_at, p.updated_at), portal_opened_by = p.published_by
WHERE p.portal_enabled OR p.published_at IS NOT NULL
  OR EXISTS (SELECT 1 FROM project_updates u WHERE u.project_id = p.id AND u.status <> 'draft')
  OR EXISTS (SELECT 1 FROM deliverables d JOIN deliverable_versions v ON v.deliverable_id = d.id WHERE d.project_id = p.id AND v.status <> 'draft')
  OR EXISTS (SELECT 1 FROM milestones m WHERE m.project_id = p.id AND m.shared_with_client);
--> statement-breakpoint
-- Publications now send one notice: whoever had both publication emails off keeps them off.
INSERT INTO notification_preferences (user_id, kind, email)
SELECT user_id, 'portal_published', false FROM notification_preferences
WHERE kind IN ('update_published', 'version_published') AND NOT email
GROUP BY user_id HAVING count(*) = 2
ON CONFLICT (user_id, kind) DO NOTHING;
--> statement-breakpoint
-- What the client already sees gets its place in the history (and can be withdrawn from there): one publication per
-- thing, dated when it went out and counted as told, so nobody is told again. Who could see it then is not known.
WITH shown AS (
  SELECT gen_random_uuid() AS id, project_id, published_by, published_at, 'update' AS kind, id AS resource_id,
    jsonb_build_object('title', nullif(btrim(title), ''), 'text', left(body, 280), 'previous', NULL) AS snapshot
  FROM project_updates WHERE status = 'published'
  UNION ALL
  SELECT gen_random_uuid(), d.project_id, v.published_by, v.published_at, 'version', v.id,
    jsonb_build_object('title', d.title, 'text', v.note, 'previous', NULL, 'number', v.number)
  FROM deliverable_versions v JOIN deliverables d ON d.id = v.deliverable_id
  WHERE v.status = 'published' AND v.published_at IS NOT NULL AND v.published_by IS NOT NULL
  UNION ALL
  SELECT gen_random_uuid(), id, published_by, published_at, 'info', id,
    jsonb_build_object('title', NULL, 'text', published_objective, 'previous', NULL, 'status', published_status, 'previousStatus', NULL)
  FROM projects WHERE published_at IS NOT NULL AND published_by IS NOT NULL
), records AS (
  INSERT INTO portal_publications (id, project_id, published_by, published_at, reader_ids, notified_at)
  SELECT id, project_id, published_by, published_at, '{}', published_at FROM shown
)
INSERT INTO portal_publication_items (publication_id, kind, resource_id, snapshot)
SELECT id, kind, resource_id, snapshot FROM shown;
