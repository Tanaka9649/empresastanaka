"use server";

import { eq } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { isBrandSlug } from "@/lib/brands";

/** Oculta ou mostra uma empresa no Hub, nos totais gerais e no menu */
export async function setCompanyHidden(slug: string, hidden: boolean) {
  if (!isBrandSlug(slug)) throw new Error("Empresa inválida");
  await getDb().update(schema.companies).set({ isHidden: hidden }).where(eq(schema.companies.slug, slug));
  revalidateTag("companies");
  revalidatePath("/", "layout");
}
