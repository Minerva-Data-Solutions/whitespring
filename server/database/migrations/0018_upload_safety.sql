ALTER TABLE "instance_settings" ADD COLUMN "client_file_quota_bytes" bigint DEFAULT 1000000000 NOT NULL;--> statement-breakpoint
ALTER TABLE "client_accounts" ADD COLUMN "file_quota_bytes" bigint;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "client_account_id" uuid;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "scan_status" text DEFAULT 'not_scanned' NOT NULL;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_client_account_id_client_accounts_id_fk" FOREIGN KEY ("client_account_id") REFERENCES "public"."client_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_scan_status" CHECK ("files"."scan_status" in ('clean', 'not_scanned'));