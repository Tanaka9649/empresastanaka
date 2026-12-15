import { PageHeader } from "@/components/kpi";
import { FunilBoard } from "@/components/funil/funil-board";

export const metadata = { title: "Funil de postagem" };

export default function FunilPage() {
  return (
    <>
      <PageHeader title="Funil de postagem · CP" description="Gancho → Autoridade → Promessa → Triagem → Prova → Ação → Conversão → Remarketing. Cada peça tem um link que conta o clique e abre o WhatsApp com a frase do anúncio." />
      <FunilBoard />
    </>
  );
}
