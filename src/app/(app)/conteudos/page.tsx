import { PageHeader } from "@/components/kpi";
import { ConteudosBoard } from "@/components/conteudos/conteudos-board";

export const metadata = { title: "Conteúdos" };

export default function ConteudosPage() {
  return (
    <>
      <PageHeader title="Conteúdos" description="Do 💡 ideia ao ✅ publicado: arraste os cards, peça roteiro ao Luiz e use o modo gravação." />
      <ConteudosBoard />
    </>
  );
}
