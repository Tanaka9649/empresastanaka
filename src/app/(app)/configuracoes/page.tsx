import { CheckCircle2, CircleAlert } from "lucide-react";
import { PageHeader } from "@/components/kpi";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { hasDemoData } from "@/lib/demo";
import { getHiddenSlugs } from "@/lib/data/companies";
import { setCompanyHidden } from "@/app/actions/companies";
import { SubmitButton } from "@/components/action-forms";
import { BrandLogo } from "@/components/brand-logo";
import { BRAND_LIST, logoHeight } from "@/lib/brands";
import { Eye, EyeOff } from "lucide-react";
import { DemoControls } from "./demo-controls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Configurações" };

function Status({ ok, label, hint }: { ok: boolean; label: string; hint: string }) {
  return (
    <li className="flex items-start gap-3 py-2.5">
      {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-ok" /> : <CircleAlert className="mt-0.5 h-4 w-4 text-warn" />}
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
    </li>
  );
}

const WEBHOOKS = [
  ["POST /api/webhooks/crm-lead", "Leads para o CRM (Meta Ads, Zapdata, formulários)"],
  ["POST /api/webhooks/meta-metrics", "Métricas diárias das campanhas Meta Ads"],
  ["POST /api/webhooks/meta-lead-form", "Leads do Meta Lead Ads com todos os campos"],
  ["POST /api/webhooks/bling", "Pedidos, faturamento e produtos do Bling (Rasant)"],
  ["POST /api/webhooks/cakto", "Vendas, assinaturas e reembolsos da Cakto (Tangent)"],
];

export default async function SettingsPage() {
  const [demo, hidden] = await Promise.all([hasDemoData(), getHiddenSlugs()]);
  return (
    <>
      <PageHeader title="Configurações" description="Dados de demonstração, conexões e integrações" />

      <Card className="mb-4">
        <CardHeader>
          <div>
            <CardTitle>Empresas exibidas nos resultados</CardTitle>
            <CardDescription>
              Empresa oculta sai do Hub, dos totais gerais, do gráfico, do semáforo, das demandas e do menu. Os dados continuam salvos e você pode
              mostrar de novo quando quiser.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 md:grid-cols-2">
            {BRAND_LIST.map((b) => {
              const isHidden = hidden.includes(b.slug);
              return (
                <li key={b.slug} data-brand={b.slug} className="flex items-center justify-between gap-3 rounded-md border border-border px-4 py-3">
                  <span className={isHidden ? "opacity-40" : ""}>
                    <BrandLogo slug={b.slug} height={logoHeight(b.slug, 22)} />
                  </span>
                  <form action={setCompanyHidden.bind(null, b.slug, !isHidden)}>
                    <SubmitButton variant={isHidden ? "outline" : "ghost"} size="sm">
                      {isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      {isHidden ? "Mostrar" : "Ocultar"}
                    </SubmitButton>
                  </form>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Dados de demonstração</CardTitle>
              <CardDescription>
                Preenche as telas com dados de teste, todos marcados como demonstração (is_demo). Não altera nenhum dado real, nem o
                cadastro dos clientes fixos da Fecha Mais Solar.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-xs text-muted-foreground">
              Situação atual: <span className="font-medium text-foreground">{demo ? "demonstração carregada" : "somente dados reais"}</span>
            </p>
            <DemoControls hasDemo={demo} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Conexões</CardTitle>
              <CardDescription>Variáveis de ambiente configuradas na Vercel (os valores nunca aparecem aqui)</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              <Status ok={!!process.env.DATABASE_URL} label="Banco Neon" hint="DATABASE_URL" />
              <Status ok={!!process.env.AUTH_SECRET && !!process.env.ADMIN_EMAIL && !!process.env.ADMIN_PASSWORD} label="Login privado" hint="ADMIN_EMAIL, ADMIN_PASSWORD e AUTH_SECRET" />
              <Status ok={!!process.env.WEBHOOK_SECRET} label="Webhooks de entrada (n8n → plataforma)" hint="WEBHOOK_SECRET, enviado no header X-Webhook-Secret" />
              <Status ok={!!process.env.N8N_WEBHOOK_BASE_URL} label="Disparos de saída (plataforma → n8n / Hermes)" hint="N8N_WEBHOOK_BASE_URL" />
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <div>
            <CardTitle>Endpoints para o n8n</CardTitle>
            <CardDescription>Já recebem e registram os dados (protegidos pelo header X-Webhook-Secret); a gravação nas tabelas finais entra nas Etapas 3 e 4</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-border">
            {WEBHOOKS.map(([route, desc]) => (
              <li key={route} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <code className="rounded bg-muted px-2 py-1 text-xs">{route}</code>
                <span className="text-xs text-muted-foreground">{desc}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
