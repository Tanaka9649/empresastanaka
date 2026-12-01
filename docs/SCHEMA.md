# Banco de dados — Tanaka Metrics Control

PostgreSQL no Neon (projeto `tanaka-metrics-control`, região São Paulo), modelado com Drizzle ORM em `src/lib/db/schema.ts`.
Este documento é a referência para os agentes do Hermes (leitura via Neon MCP) e para os fluxos do n8n.

## Convenções

- Tabelas e colunas em inglês, `snake_case`. Valores de status em português, minúsculos, sem acento.
- Toda tabela de dados tem `company_id` → `companies.id`. Slugs: `rasant`, `fecha-mais-solar`, `tangent`, `realce`.
- Dinheiro em R$ (`numeric(12,2)`). `date` = AAAA-MM-DD. Timestamps com fuso (`timestamptz`), exibidos em America/Sao_Paulo.
- `is_demo = true` marca dados de demonstração. **Para análises reais, sempre filtre `is_demo = false`.**

## Tabelas

| Tabela | O que guarda | Valores importantes |
|---|---|---|
| `companies` | As 4 empresas | `has_crm` = false na Fecha Mais Solar |
| `clients` | Clientes + contrato | `monthly_fee` (MRR), `due_day`, `contract_status`: ativo, em_negociacao, pausado, cancelado, finalizado · `health_manual_status`: verde, amarelo, vermelho |
| `contracts_payments` | Lançamentos financeiros | `kind`: mensalidade, avulso, setup, outro · `status`: pendente, pago, cancelado · `reference_month` AAAA-MM |
| `client_health_snapshots` | Histórico do semáforo | `status`, `reasons` (lista), `is_manual` |
| `crm_stages` | Etapas do funil por empresa | `is_won`, `is_lost` |
| `crm_leads` | Leads do CRM | `source`: meta_ads, zapdata, formulario, indicacao, manual, outro · `lost_reason` |
| `client_documents` | Documentos e links | `category`: contrato, briefing, acesso, planilha, drive, outro |
| `projects` / `tasks` / `task_subtasks` | Gestor estilo Asana | `status`: backlog, em_andamento, revisao, aprovado, concluido · `priority`: baixa, media, alta, urgente · `assignee`: tanaka, ceo, trafego, criativo, social, sdr, agenda, dev |
| `meta_campaigns_daily` | Meta Ads por cliente/campanha/dia | `spend`, `impressions`, `clicks`, `leads`, `appointments`, `conversions`, `revenue` · único por (cliente, campanha, dia) |
| `meta_form_leads` | Leads do Meta Lead Ads | colunas estruturadas (`city`, `energy_kwh`, `bill_value`, `procedure`...) + **todos os campos** em `raw_fields_json` |
| `bling_orders` | Pedidos do Bling (Rasant) | `marketplace`: shopee, mercado_livre, magalu, amazon, tiktok_shop, outro |
| `marketplace_simulations` | Simulações da calculadora (Rasant) | `results_json` com os 5 canais |
| `cakto_sales` | Vendas da Cakto (Tangent) | `status`: aprovada, pendente, reembolsada, chargeback, cancelada · `sale_type`: venda, assinatura, renovacao |
| `community_updates` | Comunidade na Cakto (Tangent) | `kind`: aula, modulo, live, comunicado, outro · `status`: planejado, em_producao, publicado |
| `presentation_decks` | Apresentações de resultados por cliente | resumo executivo, próximos passos, diagnóstico de IA |
| `company_presentations` | Deck comercial de cada empresa (1 por empresa) | posicionamento, slides, cases, proposta |
| `agent_actions_log` | Tudo que entra/sai do n8n e do Hermes | `direction`: entrada, saida · `status`: ok, erro, pendente |

## Regras de cálculo

- **Faturado desde a abertura** = `SUM(amount)` de `contracts_payments` com `status = 'pago'`.
- **Faturado no mês** = idem com `paid_at` no mês corrente.
- **MRR** = `SUM(monthly_fee)` dos clientes com `contract_status = 'ativo'`.
- **Previsão a receber no mês** = lançamentos `pendente` que vencem no mês + mensalidades de contratos ativos ainda sem lançamento no mês.
- **Ticket médio** = MRR ÷ clientes ativos com mensalidade. **LTV médio** = faturado total ÷ clientes que já pagaram.
- **Serviços finalizados** = contratos `finalizado` + serviços `avulso` pagos.

## Semáforo de saúde (automático)

| Regra | Nível |
|---|---|
| CPL dos últimos 7 dias > 20% acima dos 7 anteriores | amarelo (> 50%: vermelho) |
| Campanha gastou nos dias −9 a −3 e não gastou nos últimos 3 dias | vermelho |
| Pedidos do Bling caíram > 30% (7 dias vs 7 anteriores) | amarelo (> 60%: vermelho) |
| Tarefa vencida e não concluída | amarelo (3+ ou urgente: vermelho) |
| Pagamento pendente vencido | amarelo |

O ajuste manual (`clients.health_manual_status` + justificativa) sobrepõe o automático e gera um registro em `client_health_snapshots`.

## Consultas úteis para os agentes

```sql
-- MRR e clientes ativos por empresa
SELECT co.name, SUM(c.monthly_fee) AS mrr, COUNT(*) AS ativos
FROM clients c JOIN companies co ON co.id = c.company_id
WHERE c.contract_status = 'ativo' AND c.is_demo = false
GROUP BY co.name;

-- CPL por cliente nos últimos 7 dias
SELECT c.name, SUM(m.spend) / NULLIF(SUM(m.leads), 0) AS cpl
FROM meta_campaigns_daily m JOIN clients c ON c.id = m.client_id
WHERE m.date > CURRENT_DATE - 7 AND m.is_demo = false
GROUP BY c.name;
```
