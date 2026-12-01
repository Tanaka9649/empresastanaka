import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb, schema } from "@/lib/db";
import { BRANDS, isBrandSlug } from "@/lib/brands";

/** Busca a empresa pelo slug da URL (404 se não existir). Cacheado por requisição. */
export const getCompanyOr404 = cache(async (slug: string) => {
  if (!isBrandSlug(slug)) notFound();
  const company = await getDb().query.companies.findFirst({ where: eq(schema.companies.slug, slug) });
  if (!company) notFound();
  return { company, brand: BRANDS[slug] };
});
