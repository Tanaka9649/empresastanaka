# Saúde Tributária — piloto 0.1.0
CP Desenvolvimento Empresarial · Documento Mestre V1 de 23/12/2026.

## Publicação para testes
Este pacote é um site estático em HTML, CSS e JavaScript ES Modules. Não precisa de Node, npm, banco, backend, API, chave, domínio próprio ou arquivo .env para funcionar no Vercel.
1. Acesse https://vercel.com/drop e entre na sua conta; envie o ZIP ou extraia e envie a pasta. Alternativamente, importe um repositório Git que contenha os arquivos na raiz.
2. Se for necessário configurar manualmente: Framework Preset: Other; raiz: pasta que contém index.html; sem comando de build, sem comando de instalação e sem diretório de output personalizado.
3. Use a URL gerada pelo Vercel para o piloto. Se disponível, habilite Deployment Protection e limite o compartilhamento ao grupo de testes. O noindex não é controle de acesso.
4. Use dados fictícios. Não execute campanhas ou libere para clientes reais até validar o motor e as integrações.
5. Para CLI: extraia o ZIP, entre na pasta e execute vercel deploy (CLI atual e conta autenticada); o primeiro deploy de um novo projeto pode ser de produção.
Documentação oficial: https://vercel.com/docs/deployments e https://vercel.com/docs/projects/deploy-from-cli.

## Testar localmente
Na pasta extraída, execute python -m http.server 8080 e abra http://localhost:8080 (não abra index.html diretamente via file://). Para verificar o motor, use Node.js: node engine.test.mjs.

## Escopo da V1 piloto
- Identidade visual do grupo no padrão Impacto, com logomarca oficial extraída do modelo aprovado em trabalho anterior.
- Landing page móvel, formulário em 4 etapas, múltiplas fontes e perguntas condicionais.
- Estimativa de IRPF consolidado mensal, DAS Anexos III/V, cenário híbrido condicionado a informações validadas, IRPJ/CSLL no presumido, ISS e contribuições informadas e IBS/CBS conforme hipóteses.
- Uma única PJ por simulação. As receitas externas não compõem o Fator R. Pró-labore e dividendos internos não devem ser duplicados como faturamento.
- Valores desconhecidos produzem indicação de estimativa parcial. A triagem fiscal é qualitativa e não presume irregularidade. Eventos locais sem valores ou contatos.
- Botões de WhatsApp, e-mail e contratação abrem mensagens de teste. Nenhum pagamento, envio, armazenamento, recuperação, QR Code, PDF, anúncio ou integração externa ativo.
- Não há cálculo comparativo de economia, validação de migração, tributação definitiva de dividendos, apuração previdenciária por competência, retenções, rotina de anamnese ou painel administrativo. Não é um laudo.

## Premissas técnicas e validação
Ano de referência: mês típico projetado para 2027; anualização simples, não ano-calendário. IRPF tabela mensal de 2026 usada como referência; desconto simplificado mensal comparado com deduções informadas; sem ajuste anual/tributação mínima. Os valores de CBS 10,5% e IBS 0,1% são hipóteses editáveis de teste; não são confirmação legal. Utilização de redução de 60% somente se elegibilidade indicada; alíquota zero cooperativa somente se confirmada pelo usuário. Regime híbrido exige confirmação e parcela do DAS a retirar informada pelo contador. Simples acima do sublimite gera ressalva; cálculo parcial. Presumido considera receita estável trimestral, adicional IRPJ e acréscimo de 10% dos coeficientes sobre excedente proporcional de R$ 5 milhões/ano, hipótese para 2027; bases hospitalares só em percentual informado como validado. ISS, previdência pessoal e patronal são valores informados. Créditos dependem de elegibilidade e documentação. Não estima créditos ou contribuições a partir de renda sem informação suficiente.

Referências a revalidar antes de uso real:
- Receita Federal, tabela IRPF 2026: https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026
- LC 123/2006, LC 214/2025 e LC 224/2025 (incluindo atualizações), Lei 15.270/2025.
- Tabela INSS 2026: https://www.gov.br/inss/pt-br/direitos-e-deveres/inscricao-e-contribuicao/tabela-de-contribuicao-mensal/
- Validar alíquotas definitivas, calendário de 2027, opções de regime e regras municipais com responsáveis técnico-jurídicos.

## Informações e decisões para V2
- Nome definitivo e domínio (opcional na V1); identidade visual e textos finais aprovados.
- Escopo, preço, prazo do Check-up e termos/aceite; política de cancelamento.
- Provedor de checkout e webhook de confirmação, credenciais configuradas exclusivamente nas variáveis de ambiente do servidor.
- DiChat/WhatsApp: documentação do endpoint para envio de documentos, número/canal oficial, autenticação, webhooks e modelo de mensagem aprovado; não colocar tokens no frontend.
- E-mail: remetente, domínio validado, serviço de envio e credenciais do servidor.
- Banco e backend: acesso restrito, retenção, exclusão, consentimento, identificador opaco, auditoria e armazenamento de PDFs com expiração; contato para privacidade.
- Matriz tributária aprovada por ano, modalidade e município; casos concretos anonimizados revisados por profissional.
- Política de métricas, eventos agregados, eventual uso de pixels somente com avaliação de privacidade. Verificar proteção de deployment e requisitos LGPD antes de publicar externamente.

## Arquivos
index.html, style.css, app.mjs, engine.mjs, assets/pier7.png, vercel.json, .vercelignore, engine.test.mjs, TESTES.md.
