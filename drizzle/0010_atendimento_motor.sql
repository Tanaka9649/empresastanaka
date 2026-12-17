CREATE TABLE "atend_saida" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinica_id" uuid NOT NULL,
	"lead_id" uuid,
	"tipo" text NOT NULL,
	"destino" text NOT NULL,
	"texto" text,
	"midia_url" text,
	"status" text DEFAULT 'pendente' NOT NULL,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"wa_message_id" text,
	"erro" text,
	"enviar_apos" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "atend_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"usado_em" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "atend_saida" ADD CONSTRAINT "atend_saida_clinica_id_atend_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."atend_clinicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "atend_saida" ADD CONSTRAINT "atend_saida_lead_id_atend_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."atend_leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "atend_saida_fila_idx" ON "atend_saida" USING btree ("clinica_id","status","enviar_apos");