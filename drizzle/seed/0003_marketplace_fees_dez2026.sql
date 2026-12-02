-- Taxas revisadas na auditoria de 02/12/2026 (fontes públicas; nenhuma conferida no painel do vendedor ainda).
-- Atualiza as 6 linhas para os novos valores de referência e zera a marca de "conferida".
INSERT INTO marketplace_fees (channel, label, tiers, min_fee, fixed_cap_pct, notes, verified_at) VALUES
 ('shopee', 'Shopee', '[{"upTo":79.99,"pct":20,"fixed":4.5},{"upTo":99.99,"pct":14,"fixed":16},{"upTo":199.99,"pct":14,"fixed":20},{"upTo":null,"pct":14,"fixed":26}]'::jsonb, 0, 50, 'CNPJ e CPF até 450 pedidos/90 dias; R$ 4,50 desde 01/10/2026; frete grátis já incluso; taxa fixa no máx. metade do preço', NULL),
 ('ml_classico', 'Mercado Livre Clássico', '[{"upTo":null,"pct":13,"fixed":0}]'::jsonb, 0, NULL, 'Média 13% (10% a 14% conforme a categoria). Custo fixo só no Flex; Full/Coleta/Agência pagam envio por peso e preço', NULL),
 ('ml_premium', 'Mercado Livre Premium', '[{"upTo":null,"pct":18,"fixed":0}]'::jsonb, 0, NULL, 'Média 18% (15% a 19% conforme a categoria). Custo fixo só no Flex; Full/Coleta/Agência pagam envio por peso e preço', NULL),
 ('magalu', 'Magalu', '[{"upTo":9.99,"pct":18,"fixed":0},{"upTo":null,"pct":18,"fixed":5}]'::jsonb, 0, NULL, '18% de referência (varia por categoria; novos sellers 9,9% por 3 meses). R$ 5 por pedido acima de R$ 10', NULL),
 ('amazon', 'Amazon', '[{"upTo":null,"pct":15,"fixed":0}]'::jsonb, 1, NULL, '15% nas demais categorias (10% a 15% por categoria); mínimo R$ 1 (R$ 2 em algumas). Plano Profissional', NULL),
 ('tiktok_shop', 'TikTok Shop', '[{"upTo":49.99,"pct":10,"fixed":4},{"upTo":null,"pct":6,"fixed":6}]'::jsonb, 0, NULL, 'Desde 15/07/2026: 10% + R$ 4 abaixo de R$ 50; 6% + R$ 6 a partir de R$ 50', NULL)
ON CONFLICT (channel) DO UPDATE SET label = EXCLUDED.label, tiers = EXCLUDED.tiers, min_fee = EXCLUDED.min_fee,
  fixed_cap_pct = EXCLUDED.fixed_cap_pct, notes = EXCLUDED.notes, verified_at = NULL, updated_at = now();
