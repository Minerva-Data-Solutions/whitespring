CREATE TABLE "client_access" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"client_account_id" uuid NOT NULL,
	"all_projects" boolean NOT NULL,
	"granted_by" text NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "client_access_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "client_project_access" (
	"client_access_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "client_project_access_client_access_id_project_id_pk" PRIMARY KEY("client_access_id","project_id")
);
--> statement-breakpoint
ALTER TABLE "invitations" ADD COLUMN "client_account_id" uuid;--> statement-breakpoint
ALTER TABLE "invitations" ADD COLUMN "project_ids" uuid[];--> statement-breakpoint
ALTER TABLE "client_access" ADD CONSTRAINT "client_access_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_access" ADD CONSTRAINT "client_access_client_account_id_client_accounts_id_fk" FOREIGN KEY ("client_account_id") REFERENCES "public"."client_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_access" ADD CONSTRAINT "client_access_granted_by_user_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_access" ADD CONSTRAINT "client_access_revoked_by_user_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_project_access" ADD CONSTRAINT "client_project_access_client_access_id_client_access_id_fk" FOREIGN KEY ("client_access_id") REFERENCES "public"."client_access"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_project_access" ADD CONSTRAINT "client_project_access_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_access_account" ON "client_access" USING btree ("client_account_id");--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_client_account_id_client_accounts_id_fk" FOREIGN KEY ("client_account_id") REFERENCES "public"."client_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_client_scope" CHECK ((scope = 'client') = (role = 'client') AND (scope = 'client') = (client_account_id IS NOT NULL));