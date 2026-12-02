# Tanaka Metrics Control

Plataforma privada de gestão das empresas **Rasant**, **Fecha Mais Solar**, **Tangent** e **REALCE**: hub consolidado, financeiro/MRR, semáforo de saúde dos clientes, CRM, projetos, áreas dos clientes e modo apresentação.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind · Recharts · Drizzle ORM · Neon PostgreSQL · Vercel.

## Variáveis de ambiente (Vercel → Settings → Environment Variables)

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | Conexão do Neon (projeto `tanaka-metrics-control`) |
| `ADMIN_EMAIL` | Seu e-mail de login |
| `ADMIN_PASSWORD` | Sua senha de login |
| `AUTH_SECRET` | Segredo da sessão (32+ caracteres aleatórios) |
| `WEBHOOK_SECRET` | Segredo que o n8n envia no header `X-Webhook-Secret` |
| `N8N_WEBHOOK_BASE_URL` | Base dos webhooks do n8n para os disparos de saída |

Depois de alterar uma variável na Vercel, faça um novo deploy (Deployments → ⋯ → Redeploy).

## Segurança

- Só o Tanaka entra (e-mail + senha → cookie de sessão HttpOnly assinado, 7 dias).
- Todas as páginas e APIs exigem login, exceto `/api/webhooks/*`, que exigem o header `X-Webhook-Secret`.
- Páginas marcadas como `noindex`.

## Webhooks de entrada (n8n → plataforma)

`POST https://SEU-DOMINIO/api/webhooks/{tipo}` com header `X-Webhook-Secret` e corpo JSON.
Todos ativos: `crm-lead`, `task-update`, `meta-metrics`, `meta-lead-form`, `bling` e `cakto`.

Campos, exemplos e disparos de saída (delegar tarefa ao Hermes): [`docs/WEBHOOKS.md`](docs/WEBHOOKS.md).

## Banco

- Schema: `src/lib/db/schema.ts` · documentação: [`docs/SCHEMA.md`](docs/SCHEMA.md)
- Migrações: `drizzle/` (geradas pelo Drizzle) + dados base em `drizzle/seed/0001_base.sql` (4 empresas, etapas do CRM, 3 clientes fixos da Fecha Mais Solar).

## Dados de demonstração

Em **Configurações** há os botões para carregar e apagar dados de teste. Tudo fica marcado com `is_demo = true` e nunca altera dados reais.

## Roteiro

- [x] **Etapa 1:** setup, login, temas por marca (claro/escuro), hub central, financeiro/MRR, semáforo de saúde
- [x] **Etapa 2:** projetos estilo Asana (Kanban, lista, calendário, subtarefas, comentários, links, delegar ao Hermes), CRM Kanban (funil personalizável, motivos de perda, conversão em cliente, entrada via n8n), documentos dos clientes
- [x] **Etapa 3:** calculadora de marketplaces + Bling (Rasant), Meta Ads + formulários (Fecha Mais Solar e REALCE), Cakto + comunidade (Tangent)
- [x] **Deck comercial de cada empresa** (antecipado da Etapa 4): editor do texto base, apresentação em tela cheia, proposta ajustável na reunião e PDF 16:9
- [x] Ocultar empresas do Hub e dos totais gerais (Configurações ou ícone no card)
- [x] **Etapa 4:** apresentação de resultados de cada cliente (período, slides automáticos por marca, tela cheia e PDF 16:9), diagnóstico com IA via n8n/Hermes (resposta na hora ou por `/api/webhooks/diagnostico`)
- [x] **Velocidade:** funções na Vercel em São Paulo (`gru1`, mesma região do Neon), cache das empresas, consultas em paralelo e telas de carregamento
