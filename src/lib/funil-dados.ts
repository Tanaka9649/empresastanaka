/* Conteúdo fixo do guia do funil de postagem (usado no servidor e na tela). */
export const ETAPAS = [
  { n: 1, nome: "Gancho", desc: "Reel de 15 a 25 s com pergunta e benefício nos primeiros 1,5 s.", medir: "retenção aos 3 s e alcance" },
  { n: 2, nome: "Autoridade", desc: "Primeiro frame ou slide 1 com rosto, nome e profissão.", medir: "visitas ao perfil" },
  { n: 3, nome: "Promessa", desc: "Slide 2 ou início do vídeo com o benefício concreto.", medir: "salvamentos e compartilhamentos" },
  { n: 4, nome: "Triagem", desc: "Duas enquetes nos stories com 3 opções cada, iguais às do funil. Cada opção leva a um conteúdo diferente.", medir: "respostas por opção" },
  { n: 5, nome: "Prova", desc: "Dois Reels falados curtos (≈10 s e ≈25 s) e um vídeo de 40 a 60 s.", medir: "tempo assistido" },
  { n: 6, nome: "Ação", desc: "CTA único: link que abre o WhatsApp com a frase do gatilho já preenchida.", medir: "cliques no link" },
  { n: 7, nome: "Conversão", desc: "A conversa no WhatsApp entra no funil do ZapData.", medir: "leads novos por peça" },
  { n: 8, nome: "Remarketing", desc: "Público de quem interagiu, via evento do Pixel.", medir: "custo por lead" },
] as const;

export const CHECKLIST = [
  ["Gancho", "O assunto fica claro nos primeiros 1,5 s, sem som? Há número ou promessa concreta?"],
  ["Identidade visual", "Cores, tipografia, logo e rosto seguem o padrão da marca nas capas, slides e stories?"],
  ["Legibilidade", "Texto grande, legenda embutida e fora das faixas cobertas pela interface?"],
  ["Sequência", "Gancho, promessa, triagem, prova e ação aparecem na ordem, sem repetição?"],
  ["Qualificação", "Cada resposta leva a um conteúdo diferente, ou todas seguem o mesmo caminho?"],
  ["Ritmo", "Quanto tempo até a primeira informação útil? Onde a pessoa provavelmente sai?"],
  ["Prova e autoridade", "Rosto, nome, registro profissional e caso real estão visíveis?"],
  ["CTA", "É único, visível e cabe em um toque? Abre o WhatsApp com a frase do gatilho?"],
  ["Medição", "Link rastreado, tag de origem e evento existem em cada etapa?"],
  ["Cuidado jurídico", "Alguma peça promete resultado ou convida direto à contratação? Passou por revisão jurídica?"],
] as const;

