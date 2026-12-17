/* Configuração de cada clínica do Atendimento (compartilhada entre tela e servidor). */

export type Pergunta = { id: string; texto: string; opcoes: string[]; campoFormulario?: string };
export type Janela = { dias: number[]; inicio: string; fim: string }; // dias 0=dom … 6=sáb; "08:00"
export type ConfigClinica = {
  mensagemInicial: string;
  perguntas: Pergunta[];
  instrucoes: string;
  acoes: { agendar: boolean; pedirFoto: boolean; atendente: boolean };
  textoFoto: string;
  scriptAgendamento: string;
  horario: { modo: "24h" | "janelas"; janelas: Janela[]; foraDoHorario: "responde" | "so_coleta" | "espera" };
  lembreteMin: number;
  intervaloSeg: number; // pausa mínima entre mensagens (anti-banimento)
};

export const CONFIG_PADRAO: ConfigClinica = {
  mensagemInicial:
    "Oi, {nome}! Aqui é da {clinica} 😊 Recebemos seu interesse em {procedimento}. Posso te fazer 2 perguntas rápidas?\n1 - Pode sim\n2 - Prefiro falar com uma atendente",
  perguntas: [
    { id: "p1", texto: "Você já fez algum procedimento estético antes?", opcoes: ["Sim", "Não"] },
    { id: "p2", texto: "Quando você gostaria de fazer?", opcoes: ["O quanto antes", "Nos próximos 30 dias", "Ainda estou pesquisando"] },
  ],
  instrucoes:
    "Você é a assistente da clínica. Seja simpática, breve e humana. Nunca faça avaliação médica, nunca prometa resultado e nunca informe preço se a clínica não autorizar. Em dúvida, passe para a atendente.",
  acoes: { agendar: true, pedirFoto: false, atendente: true },
  textoFoto: "Obrigada! Vou conversar com a doutora sobre o melhor caminho para você e já te retorno 😊",
  scriptAgendamento: "Cliente {nome} da cidade {cidade} deseja marcar um horário para consulta, quando podemos marcar?",
  horario: { modo: "24h", janelas: [{ dias: [1, 2, 3, 4, 5], inicio: "08:00", fim: "18:00" }], foraDoHorario: "responde" },
  lembreteMin: 60,
  intervaloSeg: 20,
};

export const comPadrao = (c: Partial<ConfigClinica> | null | undefined): ConfigClinica => ({
  ...CONFIG_PADRAO,
  ...(c ?? {}),
  acoes: { ...CONFIG_PADRAO.acoes, ...(c?.acoes ?? {}) },
  horario: { ...CONFIG_PADRAO.horario, ...(c?.horario ?? {}) },
});

export const STATUS_LEAD: Record<string, string> = {
  novo: "Novo", contatado: "Contatado", respondeu: "Respondeu", qualificado: "Qualificado", agendando: "Agendando",
  agendado: "Agendado", atendente: "Com atendente", parou: "Pediu para parar", erro: "Erro",
};

/** Só dígitos, com 55 na frente quando vier sem DDI. */
export function normalizarTelefone(t: string): string {
  let d = (t || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return d;
}
