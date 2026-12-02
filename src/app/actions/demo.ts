"use server";

import { revalidatePath } from "next/cache";
import { clearDemoData, hasDemoData, seedDemoData } from "@/lib/demo";
import type { ActionState } from "./clients";

export async function loadDemo(_prev: ActionState): Promise<ActionState> {
  try {
    if (await hasDemoData()) return { error: "Os dados de demonstração já estão carregados. Apague antes de carregar de novo." };
    const r = await seedDemoData();
    revalidatePath("/", "layout");
    return { ok: `Demonstração carregada: ${r.clientes} clientes, ${r.lancamentos} lançamentos, ${r.pedidos} pedidos, ${r.metricasMeta} linhas de Meta Ads, ${r.vendasCakto} vendas, ${r.tarefas} tarefas, ${r.leads} leads no CRM e ${r.formularios} leads de formulário.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Falha ao carregar a demonstração." };
  }
}

export async function removeDemo(_prev: ActionState): Promise<ActionState> {
  try {
    await clearDemoData();
    revalidatePath("/", "layout");
    return { ok: "Dados de demonstração apagados. Seus dados reais continuam intactos." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Falha ao apagar a demonstração." };
  }
}
