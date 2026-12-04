import { eq } from "drizzle-orm";
import { removeClientLogin, saveClientLogin, saveCrmDataset } from "@/app/actions/patients";
import { ConfirmSubmit } from "@/components/action-forms";
import { PatientBoard } from "@/components/patients/patient-board";
import { DatasetForm, LoginForm } from "@/components/patients/crm-settings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb, schema } from "@/lib/db";
import { getPatientLeads } from "@/lib/data/patients";
import { PATIENT_STAGES } from "@/lib/patient-crm";

export async function PatientsTab({ client }: { client: { id: string; name: string; metaCrmDatasetId: string | null } }) {
  const [leads, user] = await Promise.all([
    getPatientLeads(client.id, client.name),
    getDb().query.clientUsers.findFirst({ where: eq(schema.clientUsers.clientId, client.id) }),
  ]);
  const stages = PATIENT_STAGES.map((s) => ({ id: s.id, label: s.label, color: s.color, sendsToMeta: !!s.metaEvent }));
  const tokenOk = !!(client.metaCrmDatasetId && (process.env[`META_CAPI_TOKEN_${client.metaCrmDatasetId}`] ?? process.env.META_CAPI_TOKEN));

  return (
    <div className="space-y-6">
      <PatientBoard stages={stages} leads={leads} />

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Envio ao Meta (Leads de conversão)</CardTitle>
              <CardDescription>
                Cada mudança de etapa vai para o conjunto de dados CRM com o lead_id. Otimize a campanha por &quot;Avaliacao agendada&quot;.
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
