import { PageHeader } from "@/components/kpi";
import { PostagensBoard } from "@/components/postagens/postagens-board";

export const metadata = { title: "Postagens" };

export default function PostagensPage() {
  return (
    <>
      <PageHeader title="Postagens no Instagram" description="Suba as artes, o Luiz sugere a legenda, você valida e agenda. O robô publica no horário." />
      <PostagensBoard />
    </>
  );
}
