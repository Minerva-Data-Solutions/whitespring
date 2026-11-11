-- The initial migration created primary_color with DEFAULT '#2563eb' while the schema says '#4d5575' (Minerva slate).
ALTER TABLE "instance_settings" ALTER COLUMN "primary_color" SET DEFAULT '#4d5575';
--> statement-breakpoint
-- Installations still on the old default (never changed) get the intended slate; any colour set by hand stays.
UPDATE "instance_settings" SET "primary_color" = '#4d5575' WHERE "primary_color" = '#2563eb';
