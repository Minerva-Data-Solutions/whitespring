CREATE TABLE "summary_dismissals" (
	"user_id" text NOT NULL,
	"period" text NOT NULL,
	"starts_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "summary_dismissals_user_id_period_starts_on_pk" PRIMARY KEY("user_id","period","starts_on")
);
--> statement-breakpoint
ALTER TABLE "quick_items" ADD COLUMN "task_id" uuid;--> statement-breakpoint
ALTER TABLE "summary_dismissals" ADD CONSTRAINT "summary_dismissals_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quick_items" ADD CONSTRAINT "quick_items_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;