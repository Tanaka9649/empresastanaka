import { PageHeader } from "@/components/kpi";
import { OfficeGame } from "@/components/office/office-game";

export const metadata = { title: "Escritório" };

export default function EscritorioPage() {
  return (
    <>
      <PageHeader title="Escritório dos agentes" description="Ande pelo escritório, chame o time e faça a reunião diária" />
      <OfficeGame />
    </>
  );
}
