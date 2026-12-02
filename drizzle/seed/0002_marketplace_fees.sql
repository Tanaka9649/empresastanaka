-- Taxas de referência (out/2026) — editáveis na calculadora da Rasant. Não sobrescreve valores já ajustados.
INSERT INTO marketplace_fees (channel, label, tiers, min_fee, notes) VALUES
 ('shopee', 'Shopee', '[{"upTo":79.99,"pct":20,"fixed":4.5},{"upTo":99.99,"pct":14,"fixed":16},{"upTo":199.99,"pct":14,"fixed":20},{"upTo":null,"pct":14,"fixed":26}]', 0, 'Vendedor CNPJ, tabela desde 01/10/2026'),
 ('ml_classico', 'Mercado Livre Clássico', '[{"upTo":78.99,"pct":12,"fixed":6.5},{"upTo":null,"pct":12,"fixed":0}]', 0, 'Comissão de 10% a 14% conforme categoria; custo por unidade abaixo de R$ 79 varia por peso'),
 ('ml_premium', 'Mercado Livre Premium', '[{"upTo":78.99,"pct":17,"fixed":6.5},{"upTo":null,"pct":17,"fixed":0}]', 0, 'Comissão de 15% a 19% conforme categoria; custo por unidade abaixo de R$ 79 varia por peso'),
 ('magalu', 'Magalu', '[{"upTo":9.99,"pct":14.8,"fixed":0},{"upTo":null,"pct":14.8,"fixed":5}]', 0, 'Comissão por categoria e faturamento; R$ 5 por venda acima de R$ 10'),
 ('amazon', 'Amazon', '[{"upTo":null,"pct":13,"fixed":0}]', 1, 'Comissão de 10% a 15% por categoria, mínimo R$ 1 por item (plano Profissional)'),
 ('tiktok_shop', 'TikTok Shop', '[{"upTo":49.99,"pct":10,"fixed":4},{"upTo":null,"pct":6,"fixed":6}]', 0, 'Tabela desde 15/07/2026')
ON CONFLICT (channel) DO NOTHING;
COMMENT ON TABLE marketplace_fees IS 'Taxas dos marketplaces usadas na calculadora da Rasant: faixas de preço (tiers) com comissão % e tarifa fixa R$, e comissão mínima.';
