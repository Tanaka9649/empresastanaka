CREATE TABLE "company_presentations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"positioning" text,
	"slides_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"cases_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"proposal_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"last_prospect_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "company_presentations_company_id_unique" UNIQUE("company_id")
);
--> statement-breakpoint
ALTER TABLE "company_presentations" ADD CONSTRAINT "company_presentations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;