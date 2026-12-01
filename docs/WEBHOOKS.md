# Webhooks — Tanaka Metrics Control ⇄ n8n / Hermes

Base: `https://empresastanaka.vercel.app`

Todas as chamadas de **entrada** precisam do header `X-Webhook-Secret` com o valor de `WEBHOOK_SECRET` (Vercel → Settings → Environment Variables). Corpo sempre em JSON. Sem o header → `401`.

## Entrada (n8n → plataforma)

### `POST /api/webhooks/crm-lead` — novo lead no CRM ✅ ativo

Cria o lead na primeira etapa do funil (ou na etapa indicada). Se já existir um lead com o mesmo `external_id` ou o mesmo telefone na empresa, **não duplica**: registra um novo contato no histórico do lead.

| Campo | Obrigatório | Exemplo |
|---|---|---|
| `empresa` | sim | `rasant`, `tangent` ou `realce` (Fecha Mais Solar não tem CRM) |
| `nome` | sim | `Marcos Lima` |
| `telefone` | não | `(34) 99811-2233` |
| `email` | não | `marcos@loja.com` |
| `empresa_nome` | não | `Loja Casa & Cia` |
| `cidade` | não | `Frutal/MG` |
| `origem` | não | `meta_ads`, `zapdata`, `formulario`, `indicacao`, `manual`, `outro` |
| `valor_estimado` | não | `1800` ou `"1.800,00"` |
| `observacoes` | não | texto livre |
| `external_id` | não | id do lead no Meta/Zapdata (evita duplicados) |
| `etapa` | não | nome de uma etapa do funil, ex.: `Contato` |

Resposta: `201 {"ok":true,"lead_id":"…","created":true}` (novo) ou `200 {…,"created":false}` (já existia).

```json
{ "empresa": "realce", "nome": "Dr. André Faria", "telefone": "(16) 99700-4455", "origem": "meta_ads", "valor_estimado": "3800", "cidade": "Ribeirão Preto/SP" }
```

### `POST /api/webhooks/task-update` — retorno do agente do Hermes ✅ ativo

Usado pelo agente depois de receber uma tarefa delegada. Atualiza status, adiciona comentário e links.

| Campo | Obrigatório | Exemplo |
|---|---|---|
| `task_id` | sim | vem em `tarefa.id` no payload da delegação |
| `status` | não | `backlog`, `em_andamento`, `revisao`, `aprovado`, `concluido` |
| `agente` | não | `ceo`, `trafego`, `criativo`, `social`, `sdr`, `agenda`, `dev` |
| `comentario` | não | resultado / resumo do que o agente fez |
| `links` | não | `[{"label":"Relatório","url":"https://docs.google.com/…"}]` |

### Recebidos e registrados (processamento na Etapa 3)

`meta-metrics`, `meta-lead-form`, `bling`, `cakto` — respondem `202` e guardam o JSON em `agent_actions_log` até a Etapa 3 gravar nas tabelas finais.

## Saída (plataforma → n8n)

URL = `N8N_WEBHOOK_BASE_URL` + `/` + caminho. Hoje: `https://agentes-n8n.w5whf7.easypanel.host/webhook/<caminho>`.
A plataforma envia o header `X-Webhook-Secret` (mesmo valor) para o n8n poder conferir a origem.

### `tmc-delegar-tarefa` — botão "Delegar ao Agente Hermes"

Crie no n8n um nó **Webhook** (POST) com o caminho `tmc-delegar-tarefa`, que encaminha para o agente indicado em `agente`.

```json
{
  "tipo": "delegar_tarefa",
  "agente": "trafego",
  "instrucoes": "Analise e proponha ajustes",
  "empresa": { "slug": "fecha-mais-solar", "nome": "Fecha Mais Solar" },
  "cliente": { "id": "…", "nome": "CK Energia Solar" },
  "projeto": { "id": "…", "nome": "Operação de tráfego — dezembro" },
  "tarefa": {
    "id": "…", "titulo": "Investigar alta do CPL", "descricao": null,
    "status": "em_andamento", "prioridade": "urgente", "prazo": "2026-11-30",
    "subtarefas": [{ "titulo": "Checar frequência dos criativos", "feita": false }],
    "links": [{ "label": "Relatório", "url": "https://drive.google.com/…" }]
  },
  "retorno": { "endpoint": "/api/webhooks/task-update", "task_id": "…" }
}
```

Se o n8n responder com erro (ou estiver fora do ar), a tarefa **não** muda de responsável e o erro aparece no painel da tarefa e em `agent_actions_log`.

### `tmc-diagnostico-ia` — "Gerar Diagnóstico com IA" (Etapa 4)
