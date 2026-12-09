export const metadata = { title: "Política de Privacidade — PIER7 Postagens" };

export default function Privacidade() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 text-sm leading-relaxed">
      <h1 className="mb-2 text-2xl font-bold">Política de Privacidade — PIER7 Postagens</h1>
      <p className="mb-2">Responsável: DM Empresarial LTDA (Grupo PIER7) · Av. Coronel Delfino Nunes, 1111 · Frutal/MG · CEP 38204-088</p>
      <p className="mb-6 text-muted-foreground">Última atualização: 9 de dezembro de 2026</p>
      <p className="mb-4">O PIER7 Postagens é uma ferramenta interna do grupo PIER7 (Frutal/MG, Brasil) usada exclusivamente para agendar e publicar conteúdos nas contas próprias das empresas do grupo no Instagram, Facebook, TikTok e YouTube.</p>
      <h2 className="mb-2 mt-6 font-semibold">Dados que acessamos</h2>
      <p className="mb-4">Acessamos apenas as contas que a própria empresa autorizou, com as permissões mínimas para publicar conteúdo e ler informações básicas do perfil ou canal (nome e identificador). Não coletamos dados de terceiros, seguidores ou visitantes.</p>
      <h2 className="mb-2 mt-6 font-semibold">Como usamos</h2>
      <p className="mb-4">Os dados e tokens de acesso servem somente para publicar os vídeos e as imagens que a equipe agenda. Não vendemos, compartilhamos nem usamos esses dados para publicidade.</p>
      <h2 className="mb-2 mt-6 font-semibold">Armazenamento e segurança</h2>
      <p className="mb-4">Os tokens ficam guardados em variáveis de ambiente protegidas, nos servidores da ferramenta, com acesso restrito à equipe da PIER7.</p>
      <h2 className="mb-2 mt-6 font-semibold">Revogação e exclusão</h2>
      <p className="mb-4">O acesso pode ser revogado a qualquer momento nas configurações de segurança da conta Google (myaccount.google.com/permissions), do TikTok ou do Meta. Para pedir a exclusão de dados, escreva para pier7equipe@gmail.com.</p>
      <h2 className="mb-2 mt-6 font-semibold">YouTube API Services</h2>
      <p className="mb-4">Esta ferramenta usa os <b>YouTube API Services</b> (YouTube Data API v3) apenas para enviar vídeos aos canais próprios do grupo (escopo youtube.upload) e confirmar qual canal está autorizado (escopo youtube.readonly). Ao autorizar, você concorda com os Termos de Serviço do YouTube (<a className="underline" href="https://www.youtube.com/t/terms">youtube.com/t/terms</a>) e com a Política de Privacidade do Google (<a className="underline" href="https://policies.google.com/privacy">policies.google.com/privacy</a>).</p>
      <p className="mb-4"><b>Exclusão de dados:</b> o acesso pode ser revogado a qualquer momento em <a className="underline" href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>. Ao revogar, ou mediante pedido para pier7equipe@gmail.com, os tokens armazenados são apagados em até 7 dias. Não guardamos dados de outros usuários ou canais.</p>
      <p className="mb-4">O uso de dados do YouTube segue os Termos de Serviço do YouTube (youtube.com/t/terms) e a Política de Privacidade do Google (policies.google.com/privacy).</p>
      <h2 className="mb-2 mt-6 font-semibold">Contato</h2>
      <p>pier7equipe@gmail.com</p>
    </main>
  );
}
