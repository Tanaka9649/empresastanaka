import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { asc } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb, schema } from "@/lib/db";
import { BRANDS, isBrandSlug } from "@/lib/brands";

export const COMPANIES_TAG = "companies";

/**
 * As 4 empresas quase nunca mudam: ficam em cache entre requisições (5 min ou até
 * alguém ocultar/mostrar uma empresa, que invalida a tag). Evita uma ida ao banco por tela.
 */
const loadCompanies = unstable_cache(
  async () => {
    const rows = await getDb().query.companies.findMany({ orderBy: [asc(schema.companies.sortOrder)] });
    // Datas viram texto no cache; nenhuma tela usa companies.createdAt
    return rows.map(({ createdAt: _c, ...r }) => r);
  },
  ["companies-v1"],
  { tags: [COMPANIES_TAG], revalidate: 300 },
);

export const getAllCompanies = cache(async () => loadCompanies());

/** Busca a empresa pelo slug da URL (404 se não existir). */
export const getCompanyOr404 = cache(async (slug: string) => {
  if (!isBrandSlug(slug)) notFound();
  const company = (await getAllCompanies()).find((c) => c.slug === slug);
  if (!company) notFound();
  return { company, brand: BRANDS[slug] };
});

/** Slugs das empresas ocultas (somem do Hub, dos totais gerais e do menu). Nunca derruba a tela. */
export const getHiddenSlugs = cache(async (): Promise<string[]> => {
  try {
    return (await getAllCompanies()).filter((r) => r.isHidden).map((r) => r.slug);
  } catch {
    return [];
  }
});
