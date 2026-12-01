import type { BrandSlug } from "@/lib/brands";

/** Conteúdo do deck comercial de uma empresa (texto base salvo em company_presentations) */
export type DeckContent = {
  positioning: string;
  coverSubtitle: string;
  about: { title: string; text: string; method: { title: string; text: string }[] };
  numbers: {
    title: string;
    showLive: boolean; // mostra clientes ativos e serviços finalizados reais
    highlights: { value: string; label: string }[];
    cases: { title: string; result: string; description: string }[];
  };
  scope: { title: string; items: string[]; differentials: string[]; deliverables: string[] };
  proposal: {
    title: string;
    plans: { name: string; price: string; period: string; items: string[] }[];
    conditions: string;
    nextSteps: string[];
    validity: string;
  };
  contact: { name: string; phone: string; email: string; site: string };
};

const contact = { name: "Guilherme Tanaka", phone: "", email: "", site: "" };
const nextSteps = ["Aprovação da proposta", "Assinatura do contrato", "Reunião de onboarding e início dos trabalhos"];

/** Rascunhos iniciais — tudo é editável em /[empresa]/apresentacao */
export const DEFAULT_DECKS: Record<BrandSlug, DeckContent> = {
  rasant: {
    positioning: "Gestão completa das suas vendas nos marketplaces",
    coverSubtitle: "Shopee · Mercado Livre · Magalu · Amazon · TikTok Shop",
    about: {
      title: "Quem somos",
      text: "A Rasant cuida da operação da sua loja nos principais marketplaces do Brasil: anúncios, precificação, campanhas e acompanhamento diário, para você vender mais com margem saudável.",
      method: [
        { title: "Diagnóstico", text: "Análise das contas, catálogo, preços e concorrência." },
        { title: "Estrutura", text: "Cadastro e otimização de anúncios em cada canal." },
        { title: "Precificação", text: "Cálculo de taxas, frete e margem por marketplace." },
        { title: "Gestão diária", text: "Campanhas, reputação, perguntas e estoque." },
        { title: "Resultado", text: "Relatório mensal com vendas e faturamento do Bling." },
      ],
    },
    numbers: { title: "Números e resultados", showLive: true, highlights: [{ value: "5", label: "marketplaces atendidos" }], cases: [] },
    scope: {
      title: "Escopo, diferenciais e entregáveis",
      items: ["Cadastro e otimização de anúncios", "Gestão de campanhas nos marketplaces", "Precificação com cálculo de taxas e margem", "Acompanhamento de reputação e atendimento"],
      differentials: ["Calculadora própria de margem por canal", "Acompanhamento com dados do Bling", "Atendimento próximo, sem intermediários"],
      deliverables: ["Relatório mensal de vendas", "Comparativo por marketplace", "Plano de ação do mês seguinte"],
    },
    proposal: { title: "Proposta comercial", plans: [{ name: "Gestão de Marketplaces", price: "R$ —", period: "/mês", items: ["Defina os itens do plano no editor"] }], conditions: "", nextSteps, validity: "15 dias" },
    contact,
  },
  "fecha-mais-solar": {
    positioning: "Tráfego pago especializado para empresas de energia solar",
    coverSubtitle: "Mais orçamentos qualificados, mais sistemas vendidos",
    about: {
      title: "Quem somos",
      text: "A Fecha Mais Solar é focada em geração de demanda com tráfego pago para empresas de energia solar: campanhas no Meta Ads, formulários qualificados e acompanhamento dos resultados até o orçamento.",
      method: [
        { title: "Diagnóstico", text: "Região, ticket médio e capacidade de atendimento da empresa." },
        { title: "Campanhas", text: "Meta Ads com criativos e públicos pensados para energia solar." },
        { title: "Qualificação", text: "Formulários com consumo, conta de luz e cidade do lead." },
        { title: "Otimização", text: "Ajustes semanais de CPL, criativos e regiões." },
        { title: "Relatório", text: "Resultados por campanha, cidade e faixa de consumo." },
      ],
    },
    numbers: {
      title: "Números e prova social",
      showLive: true,
      highlights: [
        { value: "+3 anos", label: "no setor de energia solar" },
        { value: "+R$ 10 mi", label: "em sistemas vendidos nas operações em que atuamos" },
        { value: "+75", label: "empresas do setor solar atendidas" },
      ],
      cases: [],
    },
    scope: {
      title: "Escopo, diferenciais e entregáveis",
      items: ["Gestão de campanhas no Meta Ads", "Criação e testes de criativos", "Formulários de qualificação", "Acompanhamento de leads e orçamentos"],
      differentials: ["Especialização em energia solar", "Relatório de cidades e consumo dos leads", "Foco em orçamento, não só em clique"],
      deliverables: ["Relatório mensal de resultados", "Painel de leads por cidade e consumo", "Reunião mensal de alinhamento"],
    },
    proposal: { title: "Proposta comercial", plans: [{ name: "Tráfego Pago Solar", price: "R$ —", period: "/mês", items: ["Defina os itens do plano no editor"] }], conditions: "", nextSteps, validity: "15 dias" },
    contact,
  },
  tangent: {
    positioning: "Inteligência artificial aplicada ao seu negócio",
    coverSubtitle: "Cursos práticos e automações sob medida",
    about: {
      title: "Quem somos",
      text: "A Tangent ensina e implementa IA de forma prática: cursos para equipes e automações que economizam tempo no dia a dia da empresa.",
      method: [
        { title: "Diagnóstico", text: "Mapeamento dos processos que mais consomem tempo." },
        { title: "Capacitação", text: "Treinamento prático da equipe com ferramentas de IA." },
        { title: "Automação", text: "Implementação de agentes e fluxos automatizados." },
        { title: "Acompanhamento", text: "Ajustes e evolução contínua das automações." },
      ],
    },
    numbers: { title: "Números e resultados", showLive: true, highlights: [], cases: [] },
    scope: {
      title: "Escopo, diferenciais e entregáveis",
      items: ["Cursos e treinamentos de IA", "Automação de processos", "Agentes de IA para atendimento e operação"],
      differentials: ["Conteúdo prático, aplicado ao negócio", "Implementação junto com a equipe", "Comunidade de alunos"],
      deliverables: ["Acesso aos cursos", "Automações em funcionamento", "Documentação dos fluxos"],
    },
    proposal: { title: "Proposta comercial", plans: [{ name: "Plano Tangent", price: "R$ —", period: "", items: ["Defina os itens do plano no editor"] }], conditions: "", nextSteps, validity: "15 dias" },
    contact,
  },
  realce: {
    positioning: "Captação de pacientes para rinoplastia e rinomodelação",
    coverSubtitle: "Mais consultas agendadas com o paciente certo",
    about: {
      title: "Quem somos",
      text: "A REALCE é especializada em atrair pacientes para rinoplastia e rinomodelação, com campanhas no Meta Ads e qualificação dos contatos até a consulta agendada.",
      method: [
        { title: "Diagnóstico", text: "Posicionamento do médico, região e agenda disponível." },
        { title: "Campanhas", text: "Meta Ads com criativos específicos para rino." },
        { title: "Qualificação", text: "Formulário com queixa, procedimento e previsão de cirurgia." },
        { title: "Agendamento", text: "Acompanhamento dos leads até a consulta." },
        { title: "Relatório", text: "Custo por consulta, cirurgias fechadas e retorno." },
      ],
    },
    numbers: { title: "Números e resultados", showLive: true, highlights: [], cases: [] },
    scope: {
      title: "Escopo, diferenciais e entregáveis",
      items: ["Gestão de campanhas no Meta Ads", "Criativos para rinoplastia e rinomodelação", "Formulários de qualificação de pacientes", "Acompanhamento de consultas e cirurgias"],
      differentials: ["Foco exclusivo em rino", "Métricas até a cirurgia fechada", "Relatório de cidades e perfil dos pacientes"],
      deliverables: ["Relatório mensal de resultados", "Painel de leads e consultas", "Reunião mensal de alinhamento"],
    },
    proposal: { title: "Proposta comercial", plans: [{ name: "Captação REALCE", price: "R$ —", period: "/mês", items: ["Defina os itens do plano no editor"] }], conditions: "", nextSteps, validity: "15 dias" },
    contact,
  },
};

/** Junta o texto salvo com os rascunhos (campos novos ficam com o valor padrão) */
export function mergeDeck(slug: BrandSlug, row?: { positioning: string | null; slides: unknown; cases: unknown; proposal: unknown } | null): DeckContent {
  const d = DEFAULT_DECKS[slug];
  if (!row) return d;
  const s = (row.slides ?? {}) as Partial<DeckContent>;
  const p = (row.proposal ?? {}) as Partial<DeckContent["proposal"]>;
  const cases = Array.isArray(row.cases) ? (row.cases as DeckContent["numbers"]["cases"]) : d.numbers.cases;
  return {
    positioning: row.positioning ?? d.positioning,
    coverSubtitle: s.coverSubtitle ?? d.coverSubtitle,
    about: { ...d.about, ...(s.about ?? {}) },
    numbers: { ...d.numbers, ...(s.numbers ?? {}), cases },
    scope: { ...d.scope, ...(s.scope ?? {}) },
    proposal: { ...d.proposal, ...p },
    contact: { ...d.contact, ...(s.contact ?? {}) },
  };
}

/* Utilitários de edição em texto: uma linha por item; campos separados por "|" */
export const linesToList = (v: string) =>
  v
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
export const linesToPairs = (v: string) =>
  linesToList(v).map((l) => {
    const [a, ...rest] = l.split("|");
    return [a.trim(), rest.join("|").trim()] as const;
  });
export const linesToTriples = (v: string) =>
  linesToList(v).map((l) => {
    const [a = "", b = "", ...rest] = l.split("|");
    return [a.trim(), b.trim(), rest.join("|").trim()] as const;
  });
