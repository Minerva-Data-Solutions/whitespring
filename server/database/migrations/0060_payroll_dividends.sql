CREATE TABLE "distributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"partner_id" uuid NOT NULL,
	"kind" text DEFAULT 'dividend' NOT NULL,
	"fiscal_year" integer,
	"paid_on" date NOT NULL,
	"gross" numeric(16, 2) NOT NULL,
	"withholding" numeric(16, 2) DEFAULT '0' NOT NULL,
	"net" numeric(16, 2) NOT NULL,
	"bank_account_id" uuid NOT NULL,
	"notes" text,
	"created_by" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "distributions_kind" CHECK ("distributions"."kind" in ('dividend', 'interim_dividend', 'other')),
	CONSTRAINT "distributions_amounts" CHECK ("distributions"."gross" > 0 and "distributions"."withholding" >= 0 and "distributions"."net" >= 0 and "distributions"."net" = "distributions"."gross" - "distributions"."withholding"),
	CONSTRAINT "distributions_fiscal_year" CHECK ("distributions"."fiscal_year" is null or "distributions"."fiscal_year" between 1900 and 2999)
);
--> statement-breakpoint
CREATE TABLE "employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"name" text NOT NULL,
	"nia" text,
	"id_document" text,
	"cass_number" text,
	"iban" text,
	"email" text,
	"started_on" date,
	"ended_on" date,
	"user_id" text,
	"notes" text,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employees_dates" CHECK ("employees"."ended_on" is null or "employees"."started_on" is null or "employees"."ended_on" >= "employees"."started_on")
);
--> statement-breakpoint
CREATE TABLE "partners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"name" text NOT NULL,
	"tax_id" text,
	"share_percent" numeric(7, 4),
	"email" text,
	"user_id" text,
	"notes" text,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partners_share" CHECK ("partners"."share_percent" is null or ("partners"."share_percent" > 0 and "partners"."share_percent" <= 100))
);
--> statement-breakpoint
CREATE TABLE "payrolls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legal_entity_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"period" date NOT NULL,
	"kind" text DEFAULT 'ordinary' NOT NULL,
	"gross" numeric(16, 2) NOT NULL,
	"cass_base" numeric(16, 2) NOT NULL,
	"worker_cass_percent" numeric(6, 3) NOT NULL,
	"worker_cass" numeric(16, 2) NOT NULL,
	"employer_cass_percent" numeric(6, 3) NOT NULL,
	"employer_cass" numeric(16, 2) NOT NULL,
	"irpf_withholding" numeric(16, 2) DEFAULT '0' NOT NULL,
	"other_deductions" numeric(16, 2) DEFAULT '0' NOT NULL,
	"other_deductions_concept" text,
	"net" numeric(16, 2) NOT NULL,
	"paid_on" date,
	"bank_account_id" uuid,
	"notes" text,
	"created_by" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payrolls_kind" CHECK ("payrolls"."kind" in ('ordinary', 'extra', 'settlement')),
	CONSTRAINT "payrolls_period" CHECK (extract(day from "payrolls"."period") = 1),
	CONSTRAINT "payrolls_amounts" CHECK ("payrolls"."gross" >= 0 and "payrolls"."cass_base" >= 0 and "payrolls"."worker_cass" >= 0 and "payrolls"."employer_cass" >= 0 and "payrolls"."irpf_withholding" >= 0 and "payrolls"."other_deductions" >= 0 and "payrolls"."net" >= 0),
	CONSTRAINT "payrolls_percents" CHECK ("payrolls"."worker_cass_percent" between 0 and 100 and "payrolls"."employer_cass_percent" between 0 and 100),
	CONSTRAINT "payrolls_net" CHECK ("payrolls"."net" = "payrolls"."gross" - "payrolls"."worker_cass" - "payrolls"."irpf_withholding" - "payrolls"."other_deductions"),
	CONSTRAINT "payrolls_paid" CHECK (("payrolls"."paid_on" is null) = ("payrolls"."bank_account_id" is null))
);
--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "payroll_worker_cass_percent" numeric(6, 3) DEFAULT '6.5' NOT NULL;--> statement-breakpoint
ALTER TABLE "legal_entities" ADD COLUMN "payroll_employer_cass_percent" numeric(6, 3) DEFAULT '15.5' NOT NULL;--> statement-breakpoint
ALTER TABLE "distributions" ADD CONSTRAINT "distributions_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distributions" ADD CONSTRAINT "distributions_partner_id_partners_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distributions" ADD CONSTRAINT "distributions_bank_account_id_bank_accounts_id_fk" FOREIGN KEY ("bank_account_id") REFERENCES "public"."bank_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distributions" ADD CONSTRAINT "distributions_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partners" ADD CONSTRAINT "partners_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partners" ADD CONSTRAINT "partners_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payrolls" ADD CONSTRAINT "payrolls_legal_entity_id_legal_entities_id_fk" FOREIGN KEY ("legal_entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payrolls" ADD CONSTRAINT "payrolls_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payrolls" ADD CONSTRAINT "payrolls_bank_account_id_bank_accounts_id_fk" FOREIGN KEY ("bank_account_id") REFERENCES "public"."bank_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payrolls" ADD CONSTRAINT "payrolls_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "distributions_entity" ON "distributions" USING btree ("legal_entity_id","paid_on");--> statement-breakpoint
CREATE INDEX "distributions_partner" ON "distributions" USING btree ("partner_id","paid_on");--> statement-breakpoint
CREATE INDEX "distributions_account" ON "distributions" USING btree ("bank_account_id","paid_on");--> statement-breakpoint
CREATE INDEX "employees_entity" ON "employees" USING btree ("legal_entity_id","name");--> statement-breakpoint
CREATE INDEX "partners_entity" ON "partners" USING btree ("legal_entity_id","name");--> statement-breakpoint
CREATE INDEX "payrolls_entity" ON "payrolls" USING btree ("legal_entity_id","period");--> statement-breakpoint
CREATE INDEX "payrolls_employee" ON "payrolls" USING btree ("employee_id","period");--> statement-breakpoint
CREATE INDEX "payrolls_account" ON "payrolls" USING btree ("bank_account_id","paid_on");--> statement-breakpoint
CREATE UNIQUE INDEX "payrolls_one_ordinary" ON "payrolls" USING btree ("employee_id","period") WHERE kind = 'ordinary';--> statement-breakpoint
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_payroll_cass" CHECK ("legal_entities"."payroll_worker_cass_percent" between 0 and 100 and "legal_entities"."payroll_employer_cass_percent" between 0 and 100);