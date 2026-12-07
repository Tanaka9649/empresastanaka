CREATE TABLE "meta_form_leads_trash" (
	"id" uuid PRIMARY KEY NOT NULL,
	"client_id" uuid NOT NULL,
	"meta_lead_id" text,
	"data" jsonb NOT NULL,
	"deleted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "meta_form_leads_trash" ADD CONSTRAINT "meta_form_leads_trash_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meta_form_leads_trash_lead_idx" ON "meta_form_leads_trash" USING btree ("meta_lead_id");