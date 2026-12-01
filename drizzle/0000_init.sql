CREATE TABLE "agent_actions_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"direction" text NOT NULL,
	"source" text DEFAULT 'n8n' NOT NULL,
	"agent" text,
	"action" text NOT NULL,
	"endpoint" text,
	"company_id" integer,
	"client_id" uuid,
	"task_id" uuid,
	"payload" jsonb,
	"response" jsonb,
	"status" text DEFAULT 'ok' NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bling_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"client_id" uuid NOT NULL,
	"bling_order_id" text NOT NULL,
	"order_number" text,
	"marketplace" text,
	"order_date" date NOT NULL,
	"status" text,
	"gross_total" numeric(12, 2) DEFAULT 0 NOT NULL,
	"net_total" numeric(12, 2) DEFAULT 0 NOT NULL,
	"fees_total" numeric(12, 2) DEFAULT 0 NOT NULL,
	"shipping" numeric(12, 2) DEFAULT 0 NOT NULL,
	"items_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cakto_sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"cakto_id" text NOT NULL,
	"product_id" text,
	"product_name" text,
	"offer_name" text,
	"customer_name" text,
	"customer_email" text,
	"amount" numeric(12, 2) DEFAULT 0 NOT NULL,
	"net_amount" numeric(12, 2) DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'aprovada' NOT NULL,
	"sale_type" text DEFAULT 'venda' NOT NULL,
	"payment_method" text,
	"sold_at" timestamp with time zone NOT NULL,
	"refunded_at" timestamp with time zone,
	"raw_payload" jsonb,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "client_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"client_id" uuid,
	"category" text DEFAULT 'outro' NOT NULL,
	"title" text NOT NULL,
	"url" text,
	"notes" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "client_health_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"client_id" uuid NOT NULL,
	"status" text NOT NULL,
	"reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_manual" boolean DEFAULT false NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"name" text NOT NULL,
	"contact_name" text,
	"contact_phone" text,
	"contact_email" text,
	"city" text,
	"segment" text,
	"is_fixed" boolean DEFAULT false NOT NULL,
	"monthly_fee" numeric(12, 2) DEFAULT 0 NOT NULL,
	"due_day" integer,
	"contract_start" date,
	"contract_renewal" date,
	"contract_status" text DEFAULT 'ativo' NOT NULL,
	"health_manual_status" text,
	"health_manual_reason" text,
	"health_manual_at" timestamp with time zone,
	"meta_ad_account_id" text,
	"bling_account_ref" text,
	"notes" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "community_updates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"kind" text DEFAULT 'aula' NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"scheduled_for" date,
	"published_at" date,
	"status" text DEFAULT 'planejado' NOT NULL,
	"link" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "companies" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"segment" text NOT NULL,
	"has_crm" boolean DEFAULT true NOT NULL,
	"opened_at" date,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "companies_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "contracts_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"client_id" uuid,
	"kind" text DEFAULT 'mensalidade' NOT NULL,
	"description" text,
	"amount" numeric(12, 2) NOT NULL,
	"reference_month" text,
	"due_date" date,
	"paid_at" date,
	"status" text DEFAULT 'pendente' NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crm_leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"stage_id" integer,
	"name" text NOT NULL,
	"company_name" text,
	"phone" text,
	"email" text,
	"city" text,
	"source" text DEFAULT 'manual' NOT NULL,
	"estimated_value" numeric(12, 2),
	"lost_reason" text,
	"notes" text,
	"interactions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"external_id" text,
	"raw_payload" jsonb,
	"position" integer DEFAULT 0 NOT NULL,
	"converted_client_id" uuid,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crm_stages" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"name" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"color" text,
	"is_won" boolean DEFAULT false NOT NULL,
	"is_lost" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "marketplace_simulations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"client_id" uuid,
	"product_name" text NOT NULL,
	"sku" text,
	"cost" numeric(12, 2) NOT NULL,
	"tax_pct" numeric(6, 2) DEFAULT 0 NOT NULL,
	"target_margin_pct" numeric(6, 2),
	"sale_price" numeric(12, 2),
	"inputs_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"results_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"best_channel" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meta_campaigns_daily" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"client_id" uuid NOT NULL,
	"date" date NOT NULL,
	"campaign_id" text NOT NULL,
	"campaign_name" text,
	"status" text,
	"spend" numeric(12, 2) DEFAULT 0 NOT NULL,
	"impressions" integer DEFAULT 0 NOT NULL,
	"reach" integer DEFAULT 0 NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	"leads" integer DEFAULT 0 NOT NULL,
	"appointments" integer DEFAULT 0 NOT NULL,
	"conversions" integer DEFAULT 0 NOT NULL,
	"revenue" numeric(12, 2) DEFAULT 0 NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meta_form_leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"client_id" uuid NOT NULL,
	"meta_lead_id" text,
	"form_id" text,
	"form_name" text,
	"campaign_id" text,
	"campaign_name" text,
	"ad_name" text,
	"lead_created_at" timestamp with time zone,
	"full_name" text,
	"phone" text,
	"email" text,
	"city" text,
	"neighborhood" text,
	"state" text,
	"energy_kwh" numeric(10, 2),
	"bill_value" numeric(12, 2),
	"procedure" text,
	"is_first_surgery" boolean,
	"surgery_forecast" text,
	"raw_fields_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'novo' NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presentation_decks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"client_id" uuid NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"executive_summary" text,
	"next_steps" text,
	"ai_generated_at" timestamp with time zone,
	"slides_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"client_id" uuid,
	"name" text NOT NULL,
	"description" text,
	"status" text DEFAULT 'ativo' NOT NULL,
	"color" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_subtasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"title" text NOT NULL,
	"done" boolean DEFAULT false NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" integer NOT NULL,
	"project_id" uuid,
	"client_id" uuid,
	"title" text NOT NULL,
	"description" text,
	"status" text DEFAULT 'backlog' NOT NULL,
	"priority" text DEFAULT 'media' NOT NULL,
	"assignee" text DEFAULT 'tanaka' NOT NULL,
	"due_date" date,
	"completed_at" timestamp with time zone,
	"position" integer DEFAULT 0 NOT NULL,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"comments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"delegated_at" timestamp with time zone,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_actions_log" ADD CONSTRAINT "agent_actions_log_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_actions_log" ADD CONSTRAINT "agent_actions_log_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_actions_log" ADD CONSTRAINT "agent_actions_log_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bling_orders" ADD CONSTRAINT "bling_orders_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bling_orders" ADD CONSTRAINT "bling_orders_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cakto_sales" ADD CONSTRAINT "cakto_sales_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_documents" ADD CONSTRAINT "client_documents_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_documents" ADD CONSTRAINT "client_documents_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_health_snapshots" ADD CONSTRAINT "client_health_snapshots_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_health_snapshots" ADD CONSTRAINT "client_health_snapshots_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_updates" ADD CONSTRAINT "community_updates_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts_payments" ADD CONSTRAINT "contracts_payments_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts_payments" ADD CONSTRAINT "contracts_payments_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_stage_id_crm_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."crm_stages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_converted_client_id_clients_id_fk" FOREIGN KEY ("converted_client_id") REFERENCES "public"."clients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_stages" ADD CONSTRAINT "crm_stages_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_simulations" ADD CONSTRAINT "marketplace_simulations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_simulations" ADD CONSTRAINT "marketplace_simulations_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meta_campaigns_daily" ADD CONSTRAINT "meta_campaigns_daily_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meta_campaigns_daily" ADD CONSTRAINT "meta_campaigns_daily_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meta_form_leads" ADD CONSTRAINT "meta_form_leads_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meta_form_leads" ADD CONSTRAINT "meta_form_leads_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presentation_decks" ADD CONSTRAINT "presentation_decks_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presentation_decks" ADD CONSTRAINT "presentation_decks_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_subtasks" ADD CONSTRAINT "task_subtasks_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_log_created_idx" ON "agent_actions_log" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "bling_orders_unique" ON "bling_orders" USING btree ("client_id","bling_order_id");--> statement-breakpoint
CREATE INDEX "bling_orders_client_date_idx" ON "bling_orders" USING btree ("client_id","order_date");--> statement-breakpoint
CREATE UNIQUE INDEX "cakto_sales_unique" ON "cakto_sales" USING btree ("cakto_id");--> statement-breakpoint
CREATE INDEX "cakto_sales_sold_idx" ON "cakto_sales" USING btree ("sold_at");--> statement-breakpoint
CREATE INDEX "docs_client_idx" ON "client_documents" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "health_client_idx" ON "client_health_snapshots" USING btree ("client_id","created_at");--> statement-breakpoint
CREATE INDEX "clients_company_idx" ON "clients" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "payments_company_idx" ON "contracts_payments" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "payments_client_idx" ON "contracts_payments" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "payments_paid_idx" ON "contracts_payments" USING btree ("paid_at");--> statement-breakpoint
CREATE INDEX "leads_company_stage_idx" ON "crm_leads" USING btree ("company_id","stage_id");--> statement-breakpoint
CREATE UNIQUE INDEX "meta_daily_unique" ON "meta_campaigns_daily" USING btree ("client_id","campaign_id","date");--> statement-breakpoint
CREATE INDEX "meta_daily_client_date_idx" ON "meta_campaigns_daily" USING btree ("client_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "meta_form_leads_unique" ON "meta_form_leads" USING btree ("meta_lead_id");--> statement-breakpoint
CREATE INDEX "meta_form_leads_client_idx" ON "meta_form_leads" USING btree ("client_id","lead_created_at");--> statement-breakpoint
CREATE INDEX "tasks_company_status_idx" ON "tasks" USING btree ("company_id","status");--> statement-breakpoint
CREATE INDEX "tasks_due_idx" ON "tasks" USING btree ("due_date");