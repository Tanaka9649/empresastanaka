import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { addDays, addMonths, currentMonth, monthBounds, todayISO } from "@/lib/format";

/**
 * Dados de demonstração — todos marcados com is_demo = true.
 * Nunca alteram dados reais: os 3 clientes fixos da Fecha Mais Solar recebem apenas
 * lançamentos e métricas de demonstração (marcados), sem mudar o cadastro deles.
 */

let seed = 7;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}
const between = (a: number, b: number) => a + rand() * (b - a);
const int = (a: number, b: number) => Math.round(between(a, b));
const round2 = (v: number) => Math.round(v * 100) / 100;

export async function hasDemoData() {
  const r = await getDb().query.clients.findFirst({ where: eq(schema.clients.isDemo, true) });
  const p = await getDb().query.contractsPayments.findFirst({ where: eq(schema.contractsPayments.isDemo, true) });
  return !!(r || p);
}

export async function clearDemoData() {
  const db = getDb();
  // Filhos primeiro (alguns ficam ligados a clientes reais, como os fixos da FMS)
  await db.delete(schema.metaCampaignsDaily).where(eq(schema.metaCampaignsDaily.isDemo, true));
  await db.delete(schema.metaFormLeads).where(eq(schema.metaFormLeads.isDemo, true));
  await db.delete(schema.blingOrders).where(eq(schema.blingOrders.isDemo, true));
  await db.delete(schema.caktoSales).where(eq(schema.caktoSales.isDemo, true));
  await db.delete(schema.communityUpdates).where(eq(schema.communityUpdates.isDemo, true));
  await db.delete(schema.tasks).where(eq(schema.tasks.isDemo, true));
  await db.delete(schema.projects).where(eq(schema.projects.isDemo, true));
  await db.delete(schema.crmLeads).where(eq(schema.crmLeads.isDemo, true));
  await db.delete(schema.clientDocuments).where(eq(schema.clientDocuments.isDemo, true));
  await db.delete(schema.contractsPayments).where(eq(schema.contractsPayments.isDemo, true));
  await db.delete(schema.clients).where(eq(schema.clients.isDemo, true)); // cascata no restante
}

type DemoClient = { name: string; fee: number; dueDay: number; monthsAgo: number; city: string; segment: string; status?: string };

export async function seedDemoData() {
  seed = 7;
  const db = getDb();
  const today = todayISO();
  const month = currentMonth();
  const companies = await db.query.companies.findMany();
  const bySlug = Object.fromEntries(companies.map((c) => [c.slug, c]));
  const rasant = bySlug["rasant"];
  const fms = bySlug["fecha-mais-solar"];
  const tangent = bySlug["tangent"];
  const realce = bySlug["realce"];
  if (!rasant || !fms || !tangent || !realce) throw new Error("Empresas base não encontradas. Rode o seed base primeiro.");

  async function createClients(companyId: number, list: DemoClient[]) {
    const rows = await db
      .insert(schema.clients)
      .values(
        list.map((c) => ({
          companyId,
          name: c.name,
          city: c.city,
          segment: c.segment,
          monthlyFee: c.fee,
          dueDay: c.dueDay,
          contractStart: `${addMonths(month, -c.monthsAgo)}-${String(Math.min(c.dueDay, 28)).padStart(2, "0")}`,
          contractRenewal: `${addMonths(month, 12 - c.monthsAgo)}-01`,
          contractStatus: c.status ?? "ativo",
          isDemo: true,
        })),
      )
      .returning();
    return rows;
  }

  const payments: (typeof schema.contractsPayments.$inferInsert)[] = [];
  function monthlyHistory(companyId: number, clientId: string, fee: number, dueDay: number, monthsAgo: number, opts: { lateLastMonth?: boolean; endMonthsAgo?: number } = {}) {
    for (let i = monthsAgo; i >= (opts.endMonthsAgo ?? 0); i--) {
      const m = addMonths(month, -i);
      const lastDay = Number(monthBounds(m).end.slice(8, 10));
      const due = `${m}-${String(Math.min(dueDay, lastDay)).padStart(2, "0")}`;
      const isCurrent = i === 0;
      const late = opts.lateLastMonth && i === 1;
      const paid = !isCurrent && !late;
      payments.push({
        companyId,
        clientId,
        kind: "mensalidade",
        description: `Mensalidade ${m.slice(5, 7)}/${m.slice(0, 4)}`,
        amount: fee,
        referenceMonth: m,
        dueDate: due,
        status: paid ? "pago" : "pendente",
        paidAt: paid ? addDays(due, int(0, 3)) : null,
        isDemo: true,
      });
    }
  }

  /* ---------------- Rasant ---------------- */
  const rasantClients = await createClients(rasant.id, [
    { name: "Bella Casa Decor (demo)", fee: 1800, dueDay: 5, monthsAgo: 9, city: "Frutal/MG", segment: "Casa e decoração" },
    { name: "Ateliê Sul Moda (demo)", fee: 2200, dueDay: 10, monthsAgo: 7, city: "Uberaba/MG", segment: "Moda feminina" },
    { name: "TechParts Brasil (demo)", fee: 1500, dueDay: 15, monthsAgo: 5, city: "São José do Rio Preto/SP", segment: "Eletrônicos" },
    { name: "Pet Feliz Store (demo)", fee: 2500, dueDay: 20, monthsAgo: 0, city: "Barretos/SP", segment: "Pet shop" },
    { name: "Boutique Aurora (demo)", fee: 0, dueDay: 5, monthsAgo: 4, city: "Frutal/MG", segment: "Moda", status: "finalizado" },
  ]);
  rasantClients.forEach((c, idx) => {
    if (c.contractStatus === "finalizado") {
      payments.push({ companyId: rasant.id, clientId: c.id, kind: "avulso", description: "Setup de contas nos marketplaces", amount: 3200, status: "pago", paidAt: addDays(today, -95), dueDate: addDays(today, -95), isDemo: true });
      return;
    }
    const monthsAgo = [9, 7, 5, 0][idx];
    monthlyHistory(rasant.id, c.id, c.monthlyFee, c.dueDay ?? 10, monthsAgo, { lateLastMonth: idx === 2 });
  });
  payments.push({ companyId: rasant.id, clientId: rasantClients[3].id, kind: "setup", description: "Setup Shopee + Mercado Livre", amount: 1200, status: "pago", paidAt: addDays(today, -3), dueDate: addDays(today, -3), isDemo: true });

  // Pedidos do Bling (TechParts com queda forte na última semana)
  const marketplaces = ["shopee", "mercado_livre", "magalu", "amazon", "tiktok_shop"];
  const orders: (typeof schema.blingOrders.$inferInsert)[] = [];
  const catalogs = [
    [["CAS-001", "Jogo de toalhas 5 peças", 129.9], ["CAS-014", "Organizador de gavetas", 49.9], ["CAS-022", "Kit potes herméticos", 89.9], ["CAS-031", "Tapete de banheiro", 39.9], ["CAS-040", "Cortina blackout", 159.9]],
    [["MOD-101", "Vestido midi canelado", 149.9], ["MOD-115", "Blusa básica algodão", 59.9], ["MOD-120", "Calça pantalona", 129.9], ["MOD-133", "Cropped tricô", 79.9]],
    [["TEC-201", "Fone bluetooth TWS", 119.9], ["TEC-208", "Carregador turbo 25W", 69.9], ["TEC-215", "Cabo USB-C 2m", 29.9], ["TEC-230", "Suporte celular veicular", 49.9], ["TEC-241", "Smartwatch fitness", 249.9]],
  ] as const;
  rasantClients.slice(0, 3).forEach((c, ci) => {
    for (let d = 60; d >= 0; d--) {
      const date = addDays(today, -d);
      const base = [6, 4, 7][ci];
      const factor = ci === 2 && d < 7 ? 0.25 : d > 30 ? 0.8 : 1;
      const count = Math.max(0, Math.round(base * factor * between(0.6, 1.4)));
      for (let k = 0; k < count; k++) {
        const cat = catalogs[ci];
        // produtos do topo do catálogo vendem mais (gera uma curva ABC realista)
        const pick = cat[Math.min(cat.length - 1, Math.floor(Math.pow(rand(), 1.8) * cat.length))];
        const qty = rand() > 0.8 ? 2 : 1;
        const gross = round2(Number(pick[2]) * qty);
        const fees = round2(gross * between(0.12, 0.2));
        orders.push({
          companyId: rasant.id,
          clientId: c.id,
          blingOrderId: `demo-${ci}-${d}-${k}`,
          orderNumber: String(10000 + ci * 1000 + d * 10 + k),
          marketplace: marketplaces[int(0, 4)],
          orderDate: date,
          status: rand() > 0.96 ? "cancelado" : rand() > 0.9 ? "em aberto" : "atendido",
          grossTotal: gross,
          feesTotal: fees,
          netTotal: round2(gross - fees),
          items: [{ sku: String(pick[0]), name: String(pick[1]), qty, price: Number(pick[2]) }],
          isDemo: true,
        });
      }
    }
  });

  /* ---------------- Fecha Mais Solar (clientes fixos reais + lançamentos demo) ---------------- */
  const fixed = await db.query.clients.findMany({ where: eq(schema.clients.companyId, fms.id) });
  const fmsFees: Record<string, number> = { "Free Energy": 3000, "CK Energia Solar": 2500, "E-Sol": 2200 };
  fixed.forEach((c, i) => {
    monthlyHistory(fms.id, c.id, fmsFees[c.name] ?? 2500, [5, 10, 15][i % 3], 6);
  });

  /* ---------------- REALCE ---------------- */
  const realceClients = await createClients(realce.id, [
    { name: "Dr. Rafael Moura (demo)", fee: 3500, dueDay: 5, monthsAgo: 4, city: "Ribeirão Preto/SP", segment: "Cirurgião plástico" },
    { name: "Clínica Perfil Ideal (demo)", fee: 4200, dueDay: 12, monthsAgo: 3, city: "Uberlândia/MG", segment: "Clínica de rinoplastia" },
    { name: "Dra. Camila Torres (demo)", fee: 3000, dueDay: 20, monthsAgo: 1, city: "Franca/SP", segment: "Otorrinolaringologista" },
  ]);
  realceClients.forEach((c, i) => monthlyHistory(realce.id, c.id, c.monthlyFee, c.dueDay ?? 10, [4, 3, 1][i]));

  // Meta Ads diário: FMS (fixos) + REALCE. Um cliente com CPL subindo, outro com campanha parada.
  const metaRows: (typeof schema.metaCampaignsDaily.$inferInsert)[] = [];
  const metaClients = [
    ...fixed.map((c, i) => ({ c, companyId: fms.id, mode: i === 1 ? "cpl" : "ok" })),
    ...realceClients.map((c, i) => ({ c, companyId: realce.id, mode: i === 2 ? "stopped" : "ok" })),
  ];
  metaClients.forEach(({ c, companyId, mode }, ci) => {
    for (const camp of [1, 2]) {
      for (let d = 45; d >= 0; d--) {
        const stopped = mode === "stopped" && d <= 3;
        const spend = stopped ? 0 : round2(between(45, 90) / camp);
        const cplBase = companyId === fms.id ? between(18, 28) : between(35, 55);
        const cpl = mode === "cpl" && d < 7 ? cplBase * 1.6 : cplBase;
        const leads = spend > 0 ? Math.max(0, Math.round(spend / cpl)) : 0;
        const impressions = Math.round(spend * between(90, 140));
        const clicks = Math.round(impressions * between(0.01, 0.025));
        metaRows.push({
          companyId,
          clientId: c.id,
          date: addDays(today, -d),
          campaignId: `demo-${ci}-${camp}`,
          campaignName: camp === 1 ? "[Leads] Formulário — Público aberto" : "[Leads] Remarketing 30d",
          status: stopped ? "PAUSED" : "ACTIVE",
          spend,
          impressions,
          reach: Math.round(impressions * 0.7),
          clicks,
          leads,
          appointments: Math.round(leads * between(0.2, 0.35)),
          conversions: companyId === realce.id ? (rand() > 0.88 ? 1 : 0) : rand() > 0.85 ? 1 : 0,
          revenue: 0,
          isDemo: true,
        });
      }
    }
  });

  // Receita das cirurgias da REALCE (para ROI/ROAS)
  for (const m of metaRows) if (m.companyId === realce.id && m.conversions) m.revenue = (m.conversions ?? 0) * 9000;

  /* ---------------- Formulários do Meta (FMS e REALCE) ---------------- */
  const solarCities = [["Frutal", 30], ["Uberaba", 22], ["Barretos", 14], ["São José do Rio Preto", 12], ["Uberlândia", 9], ["Itapagipe", 5], ["Planura", 4], ["Colômbia", 4]] as const;
  const rinoCities = [["Ribeirão Preto", 26], ["Franca", 14], ["Uberlândia", 13], ["São Carlos", 9], ["Araraquara", 8], ["Sertãozinho", 5], ["Batatais", 4]] as const;
  const pickW = <T extends readonly [string, number]>(list: readonly T[]) => {
    const tot = list.reduce((a, x) => a + x[1], 0);
    let r = rand() * tot;
    for (const x of list) if ((r -= x[1]) <= 0) return x[0];
    return list[0][0];
  };
  const pickOne = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
  const formLeads: (typeof schema.metaFormLeads.$inferInsert)[] = [];
  metaRows.forEach((m) => {
    const solar = m.companyId === fms.id;
    for (let k = 0; k < (m.leads ?? 0); k++) {
      const city = solar ? pickW(solarCities) : pickW(rinoCities);
      const kwh = solar ? Math.round(between(180, 2600) * (rand() > 0.85 ? 2 : 1)) : null;
      const bill = kwh ? round2(kwh * between(0.85, 1.05)) : null;
      const first = rand() > 0.22;
      const fields: Record<string, string> = solar
        ? {
            full_name: `Lead ${k + 1}`,
            cidade: city,
            "consumo_medio_kwh": String(kwh),
            "valor_da_conta_de_luz": String(bill).replace(".", ","),
            "tipo_de_imovel": pickOne(["Residencial", "Residencial", "Comercial", "Rural"]),
            "tipo_de_telhado": pickOne(["Cerâmica", "Metálico", "Fibrocimento", "Laje"]),
            "pretende_financiar?": pickOne(["Sim", "Sim", "Não", "Ainda não sei"]),
          }
        : {
            full_name: `Paciente ${k + 1}`,
            cidade: city,
            "queixa_principal": pickOne(["Giba / dorso", "Ponta do nariz", "Nariz largo", "Respiração", "Desvio de septo"]),
            "primeira_rinoplastia?": first ? "Sim" : "Não, já operei",
            "previsao_para_cirurgia": pickOne(["Próximos 30 dias", "Em até 3 meses", "Em até 6 meses", "Só pesquisando"]),
            "como_conheceu": pickOne(["Instagram", "Instagram", "Indicação", "Google"]),
          };
      formLeads.push({
        companyId: m.companyId,
        clientId: m.clientId,
        metaLeadId: `demo-${m.clientId}-${m.campaignId}-${m.date}-${k}`,
        formId: "demo-form",
        formName: solar ? "Simulação de economia solar" : "Avaliação de rinoplastia",
        campaignId: m.campaignId,
        campaignName: m.campaignName,
        leadCreatedAt: new Date(`${m.date}T${String(int(8, 22)).padStart(2, "0")}:${String(int(0, 59)).padStart(2, "0")}:00-03:00`),
        fullName: fields.full_name,
        phone: `(${solar ? "34" : "16"}) 9${int(8000, 9999)}-${int(1000, 9999)}`,
        email: null,
        city,
        energyKwh: kwh,
        billValue: bill,
        procedure: solar ? null : fields.queixa_principal,
        isFirstSurgery: solar ? null : first,
        surgeryForecast: solar ? null : fields.previsao_para_cirurgia,
        rawFields: fields,
        isDemo: true,
      });
    }
  });

  /* ---------------- Tangent (vendas Cakto + comunidade; B2B começa vazio) ---------------- */
  const products = [
    { name: "Formação IA para Negócios", price: 497 },
    { name: "Comunidade Tangent (mensal)", price: 47 },
    { name: "Workshop Agentes de IA", price: 197 },
  ];
  const sales: (typeof schema.caktoSales.$inferInsert)[] = [];
  for (let d = 150; d >= 0; d--) {
    const n = int(0, 3);
    for (let k = 0; k < n; k++) {
      const p = products[int(0, 2)];
      const refunded = rand() > 0.95;
      sales.push({
        companyId: tangent.id,
        caktoId: `demo-${d}-${k}`,
        productName: p.name,
        customerName: `Aluno demo ${d}-${k}`,
        customerEmail: p.price === 47 ? `assinante${int(1, 14)}@demo.dev` : `aluno${d}${k}@demo.dev`,
        amount: p.price,
        netAmount: round2(p.price * 0.9),
        status: refunded ? "reembolsada" : "aprovada",
        saleType: p.price === 47 ? (d < 30 ? "renovacao" : "assinatura") : "venda",
        paymentMethod: rand() > 0.5 ? "pix" : "cartao",
        soldAt: new Date(`${addDays(today, -d)}T${String(int(8, 21)).padStart(2, "0")}:00:00-03:00`),
        isDemo: true,
      });
    }
  }

  /* ---------------- Projetos e tarefas ---------------- */
  const projectRows = await db
    .insert(schema.projects)
    .values([
      { companyId: rasant.id, name: "Onboarding de clientes", isDemo: true },
      { companyId: fms.id, name: "Operação de tráfego — dezembro", isDemo: true },
      { companyId: tangent.id, name: "Lançamento da comunidade", isDemo: true },
      { companyId: realce.id, name: "Campanhas de rinoplastia", isDemo: true },
    ])
    .returning();
  const proj = Object.fromEntries(projectRows.map((p) => [p.companyId, p.id]));
  const tasks: (typeof schema.tasks.$inferInsert)[] = [
    { companyId: rasant.id, projectId: proj[rasant.id], clientId: rasantClients[2].id, title: "Revisar precificação dos anúncios da Shopee", priority: "alta", status: "em_andamento", assignee: "sdr", dueDate: addDays(today, -2) },
    { companyId: rasant.id, projectId: proj[rasant.id], clientId: rasantClients[3].id, title: "Cadastrar catálogo no Mercado Livre", priority: "urgente", status: "backlog", assignee: "tanaka", dueDate: today },
    { companyId: rasant.id, projectId: proj[rasant.id], clientId: rasantClients[0].id, title: "Relatório mensal de vendas", priority: "media", status: "concluido", assignee: "tanaka", dueDate: addDays(today, -5), completedAt: new Date() },
    { companyId: fms.id, projectId: proj[fms.id], clientId: fixed[0]?.id, title: "Subir novos criativos de economia na conta", priority: "alta", status: "revisao", assignee: "criativo", dueDate: addDays(today, 1) },
    { companyId: fms.id, projectId: proj[fms.id], clientId: fixed[1]?.id, title: "Investigar alta do CPL", priority: "urgente", status: "em_andamento", assignee: "trafego", dueDate: addDays(today, -1) },
    { companyId: tangent.id, projectId: proj[tangent.id], title: "Gravar aula 3 do módulo de agentes", priority: "media", status: "em_andamento", assignee: "tanaka", dueDate: addDays(today, 3) },
    { companyId: realce.id, projectId: proj[realce.id], clientId: realceClients[2].id, title: "Reativar campanha pausada", priority: "urgente", status: "backlog", assignee: "trafego", dueDate: addDays(today, -1) },
    { companyId: realce.id, projectId: proj[realce.id], clientId: realceClients[0].id, title: "Aprovar roteiro de vídeo antes/depois", priority: "alta", status: "revisao", assignee: "criativo", dueDate: addDays(today, 2) },
  ].map((t) => ({ ...t, isDemo: true }));

  const community: (typeof schema.communityUpdates.$inferInsert)[] = [
    { companyId: tangent.id, kind: "aula", title: "Aula: Agente de atendimento no WhatsApp", status: "publicado", publishedAt: addDays(today, -6), isDemo: true },
    { companyId: tangent.id, kind: "live", title: "Live mensal de dúvidas", status: "planejado", scheduledFor: addDays(today, 8), isDemo: true },
    { companyId: tangent.id, kind: "modulo", title: "Módulo: Automação com n8n", status: "em_producao", scheduledFor: addDays(today, 15), isDemo: true },
  ];

  // Inserções em lotes (limite de parâmetros por consulta)
  const chunks = <T,>(arr: T[], size: number) => Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));
  for (const c of chunks(payments, 200)) await db.insert(schema.contractsPayments).values(c);
  for (const c of chunks(orders, 200)) await db.insert(schema.blingOrders).values(c);
  for (const c of chunks(metaRows, 200)) await db.insert(schema.metaCampaignsDaily).values(c);
  for (const c of chunks(sales, 200)) await db.insert(schema.caktoSales).values(c);
  for (const c of chunks(formLeads, 150)) await db.insert(schema.metaFormLeads).values(c);
  const insertedTasks = await db.insert(schema.tasks).values(tasks).returning({ id: schema.tasks.id, title: schema.tasks.title });
  await db.insert(schema.communityUpdates).values(community);

  // Subtarefas, comentários e links em algumas tarefas
  const byTitle = (t: string) => insertedTasks.find((x) => x.title.startsWith(t))?.id;
  const sub: (typeof schema.taskSubtasks.$inferInsert)[] = [];
  const cpl = byTitle("Investigar alta do CPL");
  if (cpl) {
    ["Comparar CPL por conjunto de anúncios", "Checar frequência dos criativos", "Testar novo público de interesse"].forEach((title, i) =>
      sub.push({ taskId: cpl, title, position: i + 1, done: i === 0 }),
    );
    await db
      .update(schema.tasks)
      .set({
        comments: [{ at: new Date().toISOString(), author: "tanaka", text: "CPL subiu na última semana, ver se é saturação de criativo." }],
        links: [{ label: "Relatório no Drive (exemplo)", url: "https://drive.google.com/" }],
      })
      .where(eq(schema.tasks.id, cpl));
  }
  const cat = byTitle("Cadastrar catálogo");
  if (cat) ["Fotos dos produtos", "Títulos e descrições", "Ficha técnica"].forEach((title, i) => sub.push({ taskId: cat, title, position: i + 1 }));
  if (sub.length) await db.insert(schema.taskSubtasks).values(sub);

  // CRM: leads nas etapas padrão (Rasant, Tangent e REALCE)
  const stages = await db.query.crmStages.findMany();
  const stageOf = (companyId: number, name: string) => stages.find((s) => s.companyId === companyId && s.name === name)?.id ?? null;
  const ago = (d: number) => new Date(Date.now() - d * 86400000);
  const leadRows: (typeof schema.crmLeads.$inferInsert)[] = [
    { companyId: rasant.id, name: "Marcos Lima", companyName: "Loja Casa & Cia", phone: "(34) 99811-2233", city: "Frutal/MG", source: "meta_ads", estimatedValue: 1800, stageId: stageOf(rasant.id, "Novo Lead") },
    { companyId: rasant.id, name: "Patrícia Souza", companyName: "Moda Bela", phone: "(17) 99654-1122", city: "Barretos/SP", source: "zapdata", estimatedValue: 2200, stageId: stageOf(rasant.id, "Contato") },
    { companyId: rasant.id, name: "Rogério Alves", companyName: "AutoPeças RA", city: "Uberaba/MG", source: "indicacao", estimatedValue: 2500, stageId: stageOf(rasant.id, "Diagnóstico") },
    { companyId: rasant.id, name: "Juliana Prado", companyName: "Doce Arte Confeitaria", source: "formulario", estimatedValue: 1500, stageId: stageOf(rasant.id, "Negociando") },
    { companyId: rasant.id, name: "Carlos Mendes", companyName: "Eletro CM", source: "meta_ads", estimatedValue: 2000, stageId: stageOf(rasant.id, "Perdido"), lostReason: "Preço / sem orçamento" },
    { companyId: tangent.id, name: "Fernanda Rocha", companyName: "Imobiliária Rocha", source: "indicacao", estimatedValue: 3500, stageId: stageOf(tangent.id, "Diagnóstico") },
    { companyId: tangent.id, name: "Diego Martins", companyName: "Contabilidade DM", source: "manual", estimatedValue: 2800, stageId: stageOf(tangent.id, "Novo Lead") },
    { companyId: realce.id, name: "Dr. André Faria", companyName: "Clínica Faria", phone: "(16) 99700-4455", city: "Ribeirão Preto/SP", source: "meta_ads", estimatedValue: 3800, stageId: stageOf(realce.id, "Contato") },
    { companyId: realce.id, name: "Dra. Luana Reis", companyName: "Reis Otorrino", city: "Uberlândia/MG", source: "indicacao", estimatedValue: 4200, stageId: stageOf(realce.id, "Negociando") },
    { companyId: realce.id, name: "Dr. Paulo Nery", source: "formulario", estimatedValue: 3000, stageId: stageOf(realce.id, "Perdido"), lostReason: "Momento errado" },
  ].map((l, i) => ({
    ...l,
    position: i,
    isDemo: true,
    createdAt: ago(20 - i),
    updatedAt: ago(10 - (i % 5)),
    interactions: [
      { at: ago(20 - i).toISOString(), text: "Lead de demonstração criado" },
      { at: ago(10 - (i % 5)).toISOString(), text: "Primeira conversa pelo WhatsApp" },
    ],
  }));
  await db.insert(schema.crmLeads).values(leadRows);

  // Documentos
  await db.insert(schema.clientDocuments).values([
    { companyId: rasant.id, clientId: rasantClients[0].id, category: "contrato", title: "Contrato de assessoria 2026", url: "https://drive.google.com/", isDemo: true },
    { companyId: rasant.id, clientId: rasantClients[0].id, category: "acesso", title: "Acessos Shopee e Mercado Livre", notes: "Senhas no gerenciador de senhas, pasta Bella Casa.", isDemo: true },
    { companyId: rasant.id, clientId: rasantClients[1].id, category: "briefing", title: "Briefing de onboarding", url: "https://docs.google.com/", isDemo: true },
    { companyId: realce.id, clientId: realceClients[0].id, category: "drive", title: "Pasta de criativos antes/depois", url: "https://drive.google.com/", isDemo: true },
    { companyId: realce.id, clientId: realceClients[1].id, category: "contrato", title: "Contrato de captação", url: "https://drive.google.com/", isDemo: true },
  ]);

  return {
    clientes: rasantClients.length + realceClients.length,
    lancamentos: payments.length,
    pedidos: orders.length,
    metricasMeta: metaRows.length,
    vendasCakto: sales.length,
    tarefas: tasks.length,
    leads: leadRows.length,
    formularios: formLeads.length,
  };
}

