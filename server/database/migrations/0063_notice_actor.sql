ALTER TABLE "notifications" ADD COLUMN "actor_id" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Notices already sent: who did it, wherever the record behind them says so. The rest stay with nobody.
UPDATE "notifications" n SET "actor_id" = CASE n."kind"
  WHEN 'agent_message' THEN (SELECT m."author_id" FROM "agent_messages" m JOIN "user" u ON u."id" = m."author_id" AND u."kind" = 'agent'
    WHERE m."thread_id"::text = n."resource_id" AND m."created_at" <= n."created_at" ORDER BY m."created_at" DESC LIMIT 1)
  WHEN 'proposal_received' THEN (SELECT p."proposed_by" FROM "proposals" p WHERE p."id"::text = n."resource_id")
  WHEN 'proposal_resolved' THEN (SELECT p."decided_by" FROM "proposals" p WHERE p."id"::text = n."resource_id")
  WHEN 'description_suggestion' THEN (SELECT s."author_id" FROM "description_suggestions" s WHERE n."dedupe_key" = 'suggestion:' || s."id")
  WHEN 'client_request' THEN (SELECT r."created_by" FROM "client_requests" r WHERE r."id"::text = n."resource_id")
  WHEN 'client_request_reply' THEN (SELECT c."author_id" FROM "comments" c WHERE n."dedupe_key" = 'reply:' || c."id")
  WHEN 'client_comment' THEN (SELECT c."author_id" FROM "comments" c JOIN "user" u ON u."id" = c."author_id" AND u."role" = 'client'
    WHERE c."resource_type" = 'deliverable' AND c."resource_id"::text = n."resource_id" AND c."created_at" <= n."created_at" ORDER BY c."created_at" DESC LIMIT 1)
  WHEN 'client_files' THEN (SELECT u."id" FROM "user" u WHERE u."id" = split_part(n."dedupe_key", ':', 3))
  WHEN 'task_assigned' THEN (SELECT a."actor_id" FROM "audit_events" a WHERE a."resource_type" = 'task' AND a."resource_id" = n."resource_id"
    AND a."action" IN ('task.create', 'task.update') AND a."at" BETWEEN n."created_at" - interval '10 seconds' AND n."created_at" ORDER BY a."at" DESC LIMIT 1)
  ELSE (SELECT d."decided_by" FROM "version_decisions" d WHERE n."dedupe_key" = 'decision:' || d."id")
END
WHERE n."kind" IN ('agent_message', 'proposal_received', 'proposal_resolved', 'description_suggestion', 'client_request', 'client_request_reply', 'client_comment', 'client_files', 'task_assigned', 'version_approved', 'version_changes_requested');
