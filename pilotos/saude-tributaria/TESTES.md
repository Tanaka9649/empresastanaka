# Roteiro de testes do piloto
Use valores fictícios e verifique cada saída. Nenhuma cobrança ou envio será realizado.

| Caso | Dados sugeridos | Comportamento esperado |
|---|---|---|
| Servidor | R$ 20.000, RPPS; previdência e deduções informadas | IRPF e contribuição pessoal, sem IBS/CBS |
| CLT + autônomo | R$ 10.000 CLT + R$ 5.000 PF, RGPS em ambos; ISS R$ 100, regime regular PF, saúde elegível, créditos 0 | IBS/CBS projetado de R$ 212 apenas sobre PF; alerta múltiplos vínculos; IRPF consolidado |
| Cooperado | R$ 10.000, elegibilidade confirmada | IBS/CBS zero na hipótese informada |
| Cooperado incerto | Idem, não sei informar | Sem presumir zero; resultado parcial |
| Simples III | PJ R$ 20.000/mês, RBT12 R$ 240.000, folha R$ 67.200 | Anexo III (28%); DAS R$ 1.460, sem IBS/CBS separado |
| Simples V | Mesmos valores, folha R$ 67.199 | Anexo V; DAS R$ 3.225 |
| Híbrido | Simples III, opção confirmada, parcela do DAS 30%, elegível, créditos zero | DAS remanescente e IBS/CBS sem duplicidade; hipótese, não parâmetro legal |
| Presumido | R$ 100.000/mês, equiparação confirmada, parcela de receita especial 50%, ISS e encargos informados | Bases ponderadas, adicional conforme limite, IBS/CBS condicionado |
| Conformidade | PF R$ 10.000 e R$ 3.000 a regularizar já incluídos | Total R$ 10.000; alerta sem dupla contagem |
| Conformidade adicional | PF R$ 10.000 e R$ 3.000 não incluídos | Total R$ 13.000; alerta |
| Informação incompleta | Valores/deduções/ISS/regime desconhecidos | Estimativa parcial e lista de lacunas; sem falsa promessa de economia |
| Conversão | Clicar WhatsApp, e-mail e Check-up | Modal de teste; sem envio ou cobrança |
| Métricas | Abrir Eventos de teste após a jornada | PageView, SimulationStarted, CalculateClicked, SimulationCompleted e solicitações locais |
| Privacidade | Atualizar a página | Respostas apagadas; nenhuma persistência de dados |

## Estado de verificação
- Motor: testes automatizados executados em Node, 15 grupos de verificações aprovados.
- Sintaxe JavaScript: verificada.
- Teste real em Chromium/Playwright: tentado, mas ambiente sem binário funcional. Deve ser realizado no Vercel (celular e desktop) antes de conceder acesso a terceiros.
- Revisão fiscal dos resultados, execução no Vercel e testes com usuários: pendentes.
