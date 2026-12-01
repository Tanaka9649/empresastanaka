-- Tanaka Metrics Control — dados base de produção (idempotente: pode rodar mais de uma vez)

INSERT INTO companies (slug, name, segment, has_crm, sort_order) VALUES
  ('rasant', 'Rasant', 'Assessoria de Marketplaces', true, 1),
  ('fecha-mais-solar', 'Fecha Mais Solar', 'Tráfego Pago para Energia Solar', false, 2),
  ('tangent', 'Tangent', 'Cursos de IA e Automação B2B', true, 3),
  ('realce', 'REALCE', 'Tráfego Pago para Rinoplastia', true, 4)
ON CONFLICT (slug) DO NOTHING;

-- Etapas padrão do CRM (só cria se a empresa ainda não tiver etapas)
INSERT INTO crm_stages (company_id, name, position, color, is_won, is_lost)
SELECT c.id, s.name, s.position, s.color, s.is_won, s.is_lost
FROM companies c
CROSS JOIN (VALUES
  ('Novo Lead', 1, '#64748B', false, false),
  ('Contato', 2, '#0EA5E9', false, false),
  ('Diagnóstico', 3, '#8B5CF6', false, false),
  ('Negociando', 4, '#F59E0B', false, false),
  ('Fechado', 5, '#16A34A', true, false),
  ('Perdido', 6, '#DC2626', false, true)
) AS s(name, position, color, is_won, is_lost)
WHERE c.has_crm = true
  AND NOT EXISTS (SELECT 1 FROM crm_stages x WHERE x.company_id = c.id);

-- Os 3 clientes fixos da Fecha Mais Solar
INSERT INTO clients (company_id, name, segment, is_fixed, contract_status)
SELECT c.id, v.name, 'Energia Solar', true, 'ativo'
FROM companies c
CROSS JOIN (VALUES ('Free Energy'), ('CK Energia Solar'), ('E-Sol')) AS v(name)
WHERE c.slug = 'fecha-mais-solar'
  AND NOT EXISTS (SELECT 1 FROM clients x WHERE x.company_id = c.id AND x.name = v.name);

-- Documentação das tabelas (lida pelos agentes do Hermes via Neon MCP)
COMMENT ON TABLE companies IS 'As 4 empresas do Tanaka. slug: rasant | fecha-mais-solar | tangent | realce. has_crm=false na Fecha Mais Solar.';
COMMENT ON TABLE clients IS 'Clientes de cada empresa com dados de contrato (monthly_fee = MRR, due_day, contract_status: ativo|em_negociacao|pausado|cancelado|finalizado) e semáforo manual (health_manual_status).';
COMMENT ON TABLE contracts_payments IS 'Lançamentos financeiros por cliente. kind: mensalidade|avulso|setup|outro. status: pendente|pago|cancelado. Faturado = soma de amount com status pago (por paid_at).';
COMMENT ON TABLE client_health_snapshots IS 'Histórico do semáforo de saúde (verde|amarelo|vermelho) com motivos em reasons.';
COMMENT ON TABLE crm_stages IS 'Etapas do funil de CRM por empresa (is_won / is_lost marcam fechado e perdido).';
COMMENT ON TABLE crm_leads IS 'Leads do CRM. source: meta_ads|zapdata|formulario|indicacao|manual|outro. lost_reason quando perdido.';
COMMENT ON TABLE client_documents IS 'Documentos e links por cliente. category: contrato|briefing|acesso|planilha|drive|outro.';
COMMENT ON TABLE projects IS 'Projetos estilo Asana por empresa (opcionalmente ligados a um cliente).';
COMMENT ON TABLE tasks IS 'Tarefas. status: backlog|em_andamento|revisao|aprovado|concluido. priority: baixa|media|alta|urgente. assignee: tanaka|ceo|trafego|criativo|social|sdr|agenda|dev.';
COMMENT ON TABLE task_subtasks IS 'Subtarefas de uma tarefa.';
COMMENT ON TABLE meta_campaigns_daily IS 'Métricas diárias de campanhas Meta Ads por cliente (uma linha por cliente+campanha+dia). CPL = spend/leads.';
COMMENT ON TABLE meta_form_leads IS 'Leads dos formulários do Meta Lead Ads com todos os campos em raw_fields_json + colunas estruturadas (cidade, kWh, conta de luz, procedimento).';
COMMENT ON TABLE bling_orders IS 'Pedidos do Bling (Rasant) por cliente. marketplace: shopee|mercado_livre|magalu|amazon|tiktok_shop|outro.';
COMMENT ON TABLE marketplace_simulations IS 'Simulações salvas da calculadora de taxas e margem dos marketplaces (Rasant).';
COMMENT ON TABLE cakto_sales IS 'Vendas da Cakto (Tangent). status: aprovada|pendente|reembolsada|chargeback|cancelada. sale_type: venda|assinatura|renovacao.';
COMMENT ON TABLE community_updates IS 'Calendário e histórico de atualizações da comunidade na Cakto (Tangent). kind: aula|modulo|live|comunicado|outro.';
COMMENT ON TABLE presentation_decks IS 'Apresentações por cliente e período (resumo executivo, próximos passos, diagnóstico de IA).';
COMMENT ON TABLE agent_actions_log IS 'Log de tudo que entra (n8n -> plataforma) e sai (plataforma -> n8n/Hermes).';
COMMENT ON TABLE company_presentations IS 'Deck institucional/comercial de cada empresa (uma linha por empresa): posicionamento, slides, cases e proposta comercial reutilizados nas reuniões com prospects.';
