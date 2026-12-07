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

### Como identificar o cliente (Meta, formulários e Bling)

Envie **um** destes campos (no corpo ou em cada item): `client_id` (id do cliente na plataforma) · `ad_account_id` (conta de anúncios do Meta, com ou sem `act_`, cadastrada no cliente) · `bling_ref` (referência da conta Bling cadastrada no cliente) · ou `empresa` + `cliente` (slug + nome exato).

### `POST /api/webhooks/meta-metrics` — métricas diárias do Meta Ads ✅

Uma linha por campanha por dia; reenviar o mesmo dia **atualiza** (não duplica). Aceita o formato do Insights do Meta (`date_start`, `spend`, `actions[]`).

```json
{ "ad_account_id": "act_123456789", "rows": [
  { "date": "2026-12-01", "campaign_id": "120210", "campaign_name": "[Leads] Solar Frutal", "status": "ACTIVE",
    "spend": 85.4, "impressions": 9120, "reach": 6100, "clicks": 142, "leads": 4,
    "consultas": 1, "cirurgias": 0, "receita": 0 } ] }
```
`leads` pode vir em `actions` (`lead`, `onsite_conversion.lead_grouped`). Na REALCE: `consultas` (agendadas), `cirurgias` (fechadas) e `receita` (R$) alimentam custo por consulta, CPA e ROI/ROAS.

### `POST /api/webhooks/meta-lead-form` — leads do Meta Lead Ads ✅

Guarda **todos os campos** do formulário e extrai cidade, bairro, consumo (kWh), conta de luz, procedimento, primeira cirurgia e previsão pelo nome da pergunta. Mesmo `id` do lead → atualiza.

```json
{ "ad_account_id": "act_123456789", "leads": [
  { "id": "1876543210", "created_time": "2026-12-01T14:32:00-0300", "form_name": "Simulação solar",
    "campaign_id": "120210", "campaign_name": "[Leads] Solar Frutal",
    "field_data": [ { "name": "full_name", "values": ["Maria Souza"] }, { "name": "phone_number", "values": ["+5534999998888"] },
                    { "name": "cidade", "values": ["Frutal"] }, { "name": "valor_da_conta_de_luz", "values": ["480"] },
                    { "name": "tipo_de_telhado", "values": ["Cerâmica"] } ] } ] }
```
Também aceita `fields: { "pergunta": "resposta" }` no lugar de `field_data`. O `campaign_id` permite calcular o CPL por cidade.

### `POST /api/webhooks/bling` — pedidos do Bling (Rasant) ✅

```json
{ "bling_ref": "loja-bella-casa", "pedidos": [
  { "id": "987654", "numero": "1532", "data": "2026-12-01", "loja": { "nome": "Shopee" }, "situacao": { "nome": "Atendido" },
    "total": 259.8, "taxas": 41.5, "frete": 0,
    "itens": [ { "codigo": "CAS-001", "descricao": "Jogo de toalhas 5 peças", "quantidade": 2, "valor": 129.9 } ] } ] }
```
O marketplace é reconhecido pelo nome da loja (Shopee, Mercado Livre, Magalu, Amazon, TikTok). Pedidos com situação “cancelado” ficam fora do faturamento.

### `POST /api/webhooks/cakto` — vendas da Tangent ✅

Aceita o webhook nativo da Cakto (`event` + `data`) ou campos simples. Eventos de reembolso/chargeback atualizam a venda original.

```json
{ "event": "purchase_approved", "data": { "id": "ck_8812", "amount": 497, "paymentMethod": "pix", "createdAt": "2026-12-01T10:00:00-03:00",
  "product": { "id": "p1", "name": "Formação IA para Negócios" }, "customer": { "name": "João", "email": "joao@email.com" } } }
```
Assinaturas: `subscription_*`/`renewed` → tipo assinatura/renovação (entram no MRR da Tangent).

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

### `tmc-diagnostico-ia` — botão "Gerar Diagnóstico com IA" ✅

Fica na aba **Apresentação de resultados** de cada cliente. A plataforma calcula os números do período e envia ao n8n,
que repassa ao agente do Hermes indicado em `agente` (Rasant → `sdr`, Fecha Mais Solar e REALCE → `trafego`, Tangent → `ceo`).

```json
{
  "evento": "diagnostico_ia",
  "deck_id": "…",
  "agente": "trafego",
  "empresa": { "slug": "fecha-mais-solar", "nome": "Fecha Mais Solar", "segmento": "…" },
  "cliente": { "id": "…", "nome": "CK Energia Solar", "segmento": "Energia Solar", "cidade": "Frutal", "mensalidade": 1500 },
  "periodo_label": "01/11/2026 a 30/11/2026",
  "resumo_automatico": "De 01/11/2026 a 30/11/2026, investimos R$ 3.044,09 …",
  "numeros": {
    "tipo": "meta",                       // meta | bling | geral
    "periodo": { "de": "2026-11-01", "ate": "2026-11-30", "anterior_de": "…", "anterior_ate": "…", "dias": 30 },
    "meta_ads": { "atual": { "spend": 0, "leads": 0, "cpl": 0, "ctr": 0, "…": 0 }, "anterior": { }, "campanhas": [ ], "serie_diaria": [ ] },
    "formularios": { "total_leads": 0, "cidades": [ ], "solar": { }, "rinoplastia": { }, "campos": [ ] },
    "marketplaces": null,                 // Rasant: atual, anterior, por_canal, curva_abc, ultimos_meses
    "entregas": [ { "title": "…", "at": "…" } ],
    "em_andamento": [ { "title": "…", "status": "em_andamento", "dueDate": "…" } ]
  },
  "instrucoes": "Escreva em português do Brasil … Responda em JSON com resumo, destaques, atencao e proximos_passos.",
  "retorno": { "endpoint": "/api/webhooks/diagnostico", "deck_id": "…" }
}
```

Não vão dados pessoais de leads (nome, telefone, e-mail) para o agente.

**Duas formas de devolver o diagnóstico (use a que for mais fácil no n8n):**

1. **Na hora:** termine o fluxo com **Respond to Webhook** devolvendo o JSON abaixo. O texto entra na apresentação assim que o botão termina.
   Funciona se o agente responder em até ~10 segundos.
2. **Depois (recomendado para o Hermes):** responda `200` logo de cara e, quando o agente terminar, faça
   `POST /api/webhooks/diagnostico` (com o header `X-Webhook-Secret`). Enquanto isso a apresentação mostra "aguardando o agente".

## Entrada do diagnóstico

### `POST /api/webhooks/diagnostico` — retorno do agente ✅

```json
{
  "deck_id": "…",
  "agente": "trafego",
  "resumo": "Em novembro o custo por lead caiu 12% …",
  "destaques": ["CPL abaixo da meta", "Frutal concentrou 30% dos leads"],
  "atencao": ["Frequência alta nos criativos antigos"],
  "proximos_passos": ["Renovar criativos", "Testar público semelhante 1%"]
}
```

- As listas podem vir como array ou como texto com um item por linha (marcadores `-`, `•` ou `1.` são removidos).
- Também são aceitos `resumo_executivo`/`summary`, `pontos_de_atencao`, `next_steps`, e o JSON embrulhado em `output` (padrão do nó AI Agent).
- Só os campos enviados são substituídos. Tudo continua editável na plataforma antes de apresentar.
- Respostas: `200 { ok, deck_id }`, `400` se faltar `deck_id` ou conteúdo, `401` sem o segredo.

## CRM de leads dos clientes e Leads de conversão do Meta

- Os leads de `meta-lead-form` aparecem na aba **Leads (CRM)** do cliente. As etapas dependem do modelo (`clients.crm_template`, definido em `src/lib/crm-templates.ts`): `estetica` (padrão da REALCE): Novo → Em contato → Pré-orçamento enviado → Avaliação agendada → Fechou → Perdido; `solar` (E-Sol): Novo → Em contato → Orçamento enviado → Visita técnica → Fechou → Perdido.
- Cada mudança de etapa envia ao conjunto de dados CRM do cliente (campo na aba) o evento da etapa (nomes sem acento; ex.: `Lead`, `Avaliacao agendada`, `Orcamento enviado`, `Fechou`), com `lead_id` e telefone/e-mail em hash (API de Conversões, `action_source: system_generated`). Perdido não envia. Etapa pulada não envia o evento dela.
- Token: variável `META_CAPI_TOKEN_<id do conjunto>` (ou `META_CAPI_TOKEN`) na Vercel.
- Exclusão de lead: só o dono, pelo ícone de lixeira no card. A linha vai para `meta_form_leads_trash` e um reenvio com o mesmo id do Meta é ignorado (`ignored` na resposta).
- Login de cliente: criado na mesma aba; entra em `/login` com o usuário e vê só `/portal`.
