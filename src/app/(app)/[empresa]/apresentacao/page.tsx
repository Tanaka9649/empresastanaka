import { ComingSoon } from "@/components/coming-soon";

export default function CompanyDeckPage() {
  return (
    <ComingSoon
      title="Apresentação comercial da empresa"
      stage="Etapa 4"
      items={[
        "Deck institucional em tela cheia, na identidade da empresa (claro/escuro)",
        "Capa com logo, posicionamento e “Preparado para: [prospect]”",
        "Quem somos & método · Números, cases e prova social (indicadores reais)",
        "Escopo, diferenciais e entregáveis",
        "Proposta comercial, investimento e próximos passos — editáveis antes do PDF",
        "Texto base salvo no banco (company_presentations) e reutilizado em toda reunião",
        "Exportar PDF em 16:9 para enviar ao prospect",
        "A apresentação de métricas de cada cliente (pós-venda) fica dentro da página do cliente",
      ]}
    />
  );
}
