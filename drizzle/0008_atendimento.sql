CREATE TABLE "atend_clinicas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_slug" text NOT NULL,
	"slug" text NOT NULL,
	"nome" text NOT NULL,
	"ativo" boolean DEFAULT false NOT NULL,
	"whatsapp_numero" text,
	"whatsapp_status" text DEFAULT 'desconectado' NOT NULL,
	"whatsapp_qr" text,
	"whatsapp_visto_em" timestamp with time zone,
	"grupo_clinica" text,
	"grupo_controle" text,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "atend_leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinica_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"telefone" text NOT NULL,
	"cidade" text,
	"procedimento" text,
	"respostas" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"origem" text DEFAULT 'formulario' NOT NULL,
	"teste" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'novo' NOT NULL,
	"ia_pausada" boolean DEFAULT false NOT NULL,
	"pausado_por" text,
	"etapa" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"agendado_para" text,
	"contato_em" timestamp with time zone,
	"lembrete_em" timestamp with time zone,
	"ultima_msg_em" timestamp with time zone,
	"erro" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "atend_mensagens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"direcao" text NOT NULL,
	"autor" text NOT NULL,
	"texto" text,
	"midia_url" text,
	"wa_message_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "atend_leads" ADD CONSTRAINT "atend_leads_clinica_id_atend_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."atend_clinicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "atend_mensagens" ADD CONSTRAINT "atend_mensagens_lead_id_atend_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."atend_leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "atend_clinicas_slug_unique" ON "atend_clinicas" USING btree ("company_slug","slug");--> statement-breakpoint
CREATE INDEX "atend_leads_clinica_idx" ON "atend_leads" USING btree ("clinica_id","created_at");--> statement-breakpoint
CREATE INDEX "atend_leads_tel_idx" ON "atend_leads" USING btree ("clinica_id","telefone");--> statement-breakpoint
CREATE INDEX "atend_msgs_lead_idx" ON "atend_mensagens" USING btree ("lead_id","created_at");