import { PageHeader } from "@/components/kpi";
import { VideosBoard } from "@/components/videos/videos-board";

export const metadata = { title: "Vídeos" };

export default function VideosPage() {
  return (
    <>
      <PageHeader title="Editor de vídeos" description="Suba o vídeo bruto, o robô edita no seu PC no estilo da marca e aprende com suas referências e correções." />
      <VideosBoard />
    </>
  );
}
