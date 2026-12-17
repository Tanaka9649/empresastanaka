export type BrandSlug = "rasant" | "fecha-mais-solar" | "tangent" | "realce";

export type Brand = {
  slug: BrandSlug;
  name: string;
  tagline: string;
  logo: string; // versão colorida (modo claro)
  logoWhite: string; // versão branca (modo escuro)
  logoAspect: number; // largura / altura
  color: string; // cor principal (modo claro)
  colorDark: string; // destaque no modo escuro
  chart: [string, string]; // cor nos gráficos [claro, escuro] — ajustada para diferenciar marcas lado a lado
  hasCrm: boolean;
  /** Área Atendimento (atendente de IA no WhatsApp das clínicas) */
  hasAtendimento?: boolean;
  /** Agente do Hermes padrão para o diagnóstico de IA desta empresa */
  diagnosticAgent: "trafego" | "sdr" | "ceo";
};

export const BRANDS: Record<BrandSlug, Brand> = {
  rasant: {
    slug: "rasant",
    name: "Rasant",
    tagline: "Gestão de Marketplaces",
    logo: "/logos/rasant.png",
    logoWhite: "/logos/rasant-white.png",
    logoAspect: 1200 / 207,
    color: "#001B40",
    colorDark: "#7AA7F0",
    chart: ["#001B40", "#7AA7F0"],
    hasCrm: true,
    diagnosticAgent: "sdr",
  },
  "fecha-mais-solar": {
    slug: "fecha-mais-solar",
    name: "Fecha Mais Solar",
    tagline: "Tráfego Pago para Energia Solar",
    logo: "/logos/fecha-mais-solar.png",
    logoWhite: "/logos/fecha-mais-solar-white.png",
    logoAspect: 898 / 215,
    color: "#4C0B1F",
    colorDark: "#E5839B",
    chart: ["#7A1430", "#E5839B"],
    hasCrm: false,
    diagnosticAgent: "trafego",
  },
  tangent: {
    slug: "tangent",
    name: "Tangent",
    tagline: "Cursos de IA e Automação",
    logo: "/logos/tangent.svg",
    logoWhite: "/logos/tangent-white.svg",
    logoAspect: 1122 / 190,
    color: "#AD4926",
    colorDark: "#E08A68",
    chart: ["#AD4926", "#E08A68"],
    hasCrm: true,
    diagnosticAgent: "ceo",
  },
  realce: {
    slug: "realce",
    name: "REALCE",
    tagline: "Captação de Pacientes para Rino",
    logo: "/logos/realce.svg",
    logoWhite: "/logos/realce-white.svg",
    logoAspect: 1847.749 / 331.2306,
    color: "#4C0D34",
    colorDark: "#D98CC2",
    chart: ["#9C4A86", "#C9A2E8"],
    hasCrm: true,
    hasAtendimento: true,
    diagnosticAgent: "trafego",
  },
};

export const BRAND_LIST: Brand[] = [BRANDS.rasant, BRANDS["fecha-mais-solar"], BRANDS.tangent, BRANDS.realce];

export function isBrandSlug(v: string): v is BrandSlug {
  return v in BRANDS;
}

export const AGENTS = [
  { id: "tanaka", label: "Tanaka" },
  { id: "ceo", label: "Agente CEO" },
  { id: "trafego", label: "Agente Tráfego" },
  { id: "criativo", label: "Agente Criativo" },
  { id: "social", label: "Agente Social" },
  { id: "sdr", label: "Agente SDR" },
  { id: "agenda", label: "Agente Agenda" },
  { id: "dev", label: "Agente Dev" },
] as const;

/** Altura "óptica" para as logos deitadas ficarem com o mesmo peso visual lado a lado */
export function logoHeight(slug: BrandSlug, base: number) {
  return Math.round(base * Math.sqrt(5.5 / BRANDS[slug].logoAspect));
}
