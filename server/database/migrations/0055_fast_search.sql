-- fast-search (v0.36.6): typo-tolerant search for the command palette. `pg_trgm` ships with PostgreSQL's contrib (the
-- official images have it, like `unaccent`) and is a trusted extension, so the database owner can create it. Without
-- it the migration stops with a clear message: there is no silent fallback.
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
EXCEPTION WHEN undefined_file OR feature_not_supported THEN
  RAISE EXCEPTION 'Whitespring needs the PostgreSQL extension "pg_trgm" (contrib): use a PostgreSQL image that ships contrib, such as the official postgres images. Original error: %', SQLERRM;
END
$$;--> statement-breakpoint
-- Trigram indexes over the same expression the search filters on (`immutable_unaccent(col)`, migration 0051): they
-- serve both `ilike '%…%'` and the word-similarity operator `<%`. Trigrams ignore case, so no lower() is needed.
CREATE INDEX IF NOT EXISTS "tasks_title_trgm" ON "tasks" USING gin (public.immutable_unaccent("title") public.gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_name_trgm" ON "projects" USING gin (public.immutable_unaccent("name") public.gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_accounts_name_trgm" ON "client_accounts" USING gin (public.immutable_unaccent("name") public.gin_trgm_ops);
