import { NextResponse } from "next/server";
import { isBrandSlug } from "@/lib/brands";
import { sessaoAtual, pode } from "@/lib/equipe";
import {
  clientesDaEmpresa, criarClinica, criarLead, excluirLeadTeste, leadsDaClinica, listarClinicas, mensagensDoLead, obterClinica, painel, pausarLead, pedirConexao, salvarClinica,
} from "@/lib/atendimento";
import { filaPendente, novoTokenMotor, statusMotor } from "@/lib/atendimento/motor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Atendimento: por enquanto só o dono (as clínicas ficam dentro das páginas das empresas). */
async function dono() {
  const s = await sessaoAtual();
  return s && pode(s.papel, "dono") ? s : null;
}

export async function GET(req: Request) {
  if (!(await dono())) return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
  const u = new URL(req.url);
  const empresa = u.searchParams.get("empresa") ?? "";
  if (!isBrandSlug(empresa)) return NextResponse.json({ ok: false, error: "empresa inválida" }, { status: 400 });
  const doCliente = u.searchParams.get("cliente");
  if (doCliente) {
    const c = (await listarClinicas(empresa)).find((x) => x.clientId === doCliente);
    return NextResponse.json({ ok: true, slug: c?.slug ?? null });
  }
  const slug = u.searchParams.get("clinica");
  if (!slug) {
    const [clinicas, clientes] = await Promise.all([listarClinicas(empresa), clientesDaEmpresa(empresa)]);
    return NextResponse.json({ ok: true, clinicas, clientes });
  }
  const c = await obterClinica(empresa, slug);
  if (!c) return NextResponse.json({ ok: false, error: "Clínica não encontrada" }, { status: 404 });
  const lead = u.searchParams.get("lead");
  const [leads, numeros, mensagens, fila, motor] = await Promise.all([leadsDaClinica(c.id), painel(c.id), lead ? mensagensDoLead(lead) : Promise.resolve([]), filaPendente(c.id), statusMotor()]);
  const { whatsappQr, ...resto } = c;
  return NextResponse.json({ ok: true, clinica: { ...resto, temQr: !!whatsappQr, qr: whatsappQr }, leads, painel: numeros, mensagens, fila, motor });
}

export async function POST(req: Request) {
  const s = await dono();
  if (!s) return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const empresa = String(b.empresa ?? "");
  if (!isBrandSlug(empresa)) return NextResponse.json({ ok: false, error: "empresa inválida" }, { status: 400 });
  try {
    switch (b.acao) {
      case "criar_clinica": {
        let nome = String(b.nome ?? "").trim();
        const clientId = b.clientId ? String(b.clientId) : null;
        if (clientId) {
          const cli = (await clientesDaEmpresa(empresa)).find((x) => x.id === clientId);
          if (!cli) throw new Error("Cliente não encontrado nesta empresa.");
          if ((await listarClinicas(empresa)).some((x) => x.clientId === clientId)) throw new Error("Esse cliente já tem Atendimento.");
          nome = nome || cli.nome;
        }
        if (!nome) throw new Error("Escolha um cliente ou dê um nome para a clínica.");
        const c = await criarClinica(empresa, nome, clientId);
        return NextResponse.json({ ok: true, slug: c.slug });
      }
      case "salvar":
        await salvarClinica(String(b.id), b as never);
        return NextResponse.json({ ok: true });
      case "conectar":
      case "desconectar":
        await pedirConexao(String(b.id), b.acao);
        return NextResponse.json({ ok: true });
      case "simular_lead": {
        const l = await criarLead(String(b.id), {
          nome: String(b.nome ?? ""), telefone: String(b.telefone ?? ""), cidade: b.cidade ? String(b.cidade) : undefined,
          procedimento: b.procedimento ? String(b.procedimento) : undefined, respostas: (b.respostas as Record<string, string>) ?? {}, origem: "simulado",
        });
        return NextResponse.json({ ok: true, lead: l.id });
      }
      case "pausar":
      case "retomar":
        await pausarLead(String(b.lead), b.acao === "pausar", s.nome);
        return NextResponse.json({ ok: true });
      case "token_motor":
        return NextResponse.json({ ok: true, token: await novoTokenMotor() });
      case "excluir_teste":
        await excluirLeadTeste(String(b.lead));
        return NextResponse.json({ ok: true });
      default:
        throw new Error("ação inválida");
    }
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
