ALTER TABLE "projects" ADD COLUMN "client_contact_by" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "published_info_publication_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "published_contact_publication_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_client_contact_by_user_id_fk" FOREIGN KEY ("client_contact_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- What the client already sees can still be taken back: 0064 gave each project's «Com va» its place in the history.
UPDATE projects p SET published_info_publication_id = (
  SELECT i.publication_id FROM portal_publication_items i JOIN portal_publications pub ON pub.id = i.publication_id
  WHERE pub.project_id = p.id AND i.kind = 'info' ORDER BY pub.published_at DESC LIMIT 1);
