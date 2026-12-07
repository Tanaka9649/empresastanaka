import { eq } from "drizzle-orm";
import { removeClientLogin, saveClientLogin, saveCrmDataset, saveCrmWaMessage } from "@/app/actions/patients";
import { ConfirmSubmit } from "@/components/action-forms";
import { PatientBoard } from "@/components/patients/patient-board";
import { DatasetForm, LoginForm, WaMessageForm } from "@/components/patients/crm-settings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb, schema } from "@/lib/db";
import { getPatientLeads } from "@/lib/data/patients";
import { findStage, getCrmTemplate } from "@/lib/crm-templates";

type TabClient = { id: string; name: string; metaCrmDatasetId: string | null; crmTemplate: string | null; crmWaMessage: string | null };

export async function PatientsTab({ client }: { client: TabClient }) {
  const template = getCrmTemplate(client.crmTemplate);
  const optimized = findStage(template, template.optimizedStage)?.metaEvent;
  const [leads, user] = await Promise.all([
    getPatientLeads(client),
    getDb().query.clientUsers.findFirst({ where: eq(schema.clientUsers.clientId, client.id) }),
  ]);
  const stages = template.stages.map((s) => ({ id: s.id, label: s.label, color: s.color, sendsToMeta: !!s.metaEvent }));
  const tokenOk = !!(client.metaCrmDatasetId && (process.env[`META_CAPI_TOKEN_${client.metaCrmDatasetId}`] ?? process.env.META_CAPI_TOKEN));

  return (
    <div className="space-y-6">
      <PatientBoard stages={stages} leads={leads} lostReasons={template.lostReasons} notesPlaceholder={template.notesPlaceholder} canDelete />

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Envio ao Meta (Leads de conversão)</CardTitle>
              <CardDescription>
                Cada mudança de etapa vai para o conjunto de dados CRM com o lead_id. Etapa para otimizar a campanha: &quot;{optimized}&quot;.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <DatasetForm action={saveCrmDataset.bind(null, client.id)} current={client.metaCrmDatasetId} />
            <p className={tokenOk ? "text-xs text-ok" : "text-xs text-bad"}>
              {tokenOk
                ? "Token da API de Conversões encontrado na Vercel ✓"
                : `Falta o token: crie na Vercel a variável META_CAPI_TOKEN_${client.metaCrmDatasetId ?? "<ID>"} e publique de novo.`}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Mensagem do WhatsApp</CardTitle>
              <CardDescription>Texto pronto do botão &quot;Chamar no WhatsApp&quot;. Use {"{nome}"} para o primeiro nome do lead.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <WaMessageForm action={saveCrmWaMessage.bind(null, client.id)} current={client.crmWaMessage ?? template.defaultWaMessage} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Acesso do cliente</CardTitle>
              <CardDescription>Login que vê só este quadro de leads. Entra pela mesma tela de login, com o usuário.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <LoginForm action={saveClientLogin.bind(null, client.id)} username={user?.username ?? null} />
            {user && (
              <form action={removeClientLogin.bind(null, client.id)} className="flex items-center justify-between gap-2 border-t border-border pt-3">
                <span className="text-xs text-muted-foreground">
                  Último acesso: {user.lastLoginAt ? user.lastLoginAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "nunca"}
                </span>
                <ConfirmSubmit message="Remover o acesso deste cliente?">Remover acesso</ConfirmSubmit>
              </form>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
