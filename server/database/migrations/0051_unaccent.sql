-- keyboard-first (v0.33.0): accent-free search. `unaccent` ships with PostgreSQL's contrib (the official images have
-- it) and is a trusted extension, so the database owner can create it. Without it the migration stops with a clear
-- message: there is no silent fallback.
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;
EXCEPTION WHEN undefined_file OR feature_not_supported THEN
  RAISE EXCEPTION 'Whitespring needs the PostgreSQL extension "unaccent" (contrib): use a PostgreSQL image that ships contrib, such as the official postgres images. Original error: %', SQLERRM;
END
$$;--> statement-breakpoint
-- `unaccent(text)` is only STABLE (it reads a dictionary that could change); with the dictionary named explicitly the
-- result is fixed, so this wrapper can be used in indexes and in any query.
CREATE OR REPLACE FUNCTION public.immutable_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;
