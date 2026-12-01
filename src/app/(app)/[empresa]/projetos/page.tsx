import { ComingSoon } from "@/components/coming-soon";

export default function ProjectsPage() {
  return (
    <ComingSoon
      title="Projetos"
      stage="Etapa 2"
      items={[
        "Kanban, lista e calendário de prazos",
        "Filtros por cliente, prioridade, status e responsável",
        "Subtarefas, comentários e links do Google Drive",
        "Botão “Delegar ao Agente Hermes” (webhook n8n)",
      ]}
    />
  );
}
