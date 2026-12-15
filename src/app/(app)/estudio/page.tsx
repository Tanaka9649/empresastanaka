import { PageHeader } from "@/components/kpi";
import { EstudioBoard } from "@/components/estudio/estudio-board";

export const metadata = { title: "Estúdio de vídeo" };

export default async function EstudioPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const { job } = await searchParams;
  return (
    <>
      <PageHeader title="Estúdio de vídeo" description="Coloque o vídeo na pasta do Drive: o PC edita, a IA revisa, você aprova e a Vizard posta." />
      <EstudioBoard jobInicial={job} />
    </>
  );
}
