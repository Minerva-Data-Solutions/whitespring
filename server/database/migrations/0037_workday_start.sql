ALTER TABLE "user" ADD COLUMN "workday_start" text;--> statement-breakpoint
ALTER TABLE "instance_settings" ADD COLUMN "workday_start" text DEFAULT '09:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_workday_start" CHECK ("user"."workday_start" is null or "user"."workday_start" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');--> statement-breakpoint
ALTER TABLE "instance_settings" ADD CONSTRAINT "instance_settings_workday_start" CHECK ("instance_settings"."workday_start" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');