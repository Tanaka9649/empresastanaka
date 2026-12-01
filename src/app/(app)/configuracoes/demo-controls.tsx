"use client";

import { useActionState } from "react";
import { Database, Trash2 } from "lucide-react";
import type { ActionState } from "@/app/actions/clients";
import { loadDemo, removeDemo } from "@/app/actions/demo";
import { Button } from "@/components/ui/button";

export function DemoControls({ hasDemo }: { hasDemo: boolean }) {
  const [loadState, loadAction, loading] = useActionState<ActionState>(loadDemo, {});
  const [clearState, clearAction, clearing] = useActionState<ActionState>(removeDemo, {});
  const msg = clearState.ok || clearState.error ? clearState : loadState;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <form action={loadAction}>
          <Button type="submit" disabled={loading || hasDemo}>
            <Database className="h-4 w-4" /> {loading ? "Carregando…" : "Carregar dados de demonstração"}
          </Button>
        </form>
        <form
          action={clearAction}
          onSubmit={(e) => {
            if (!window.confirm("Apagar todos os dados de demonstração? Dados reais não são afetados.")) e.preventDefault();
          }}
        >
          <Button type="submit" variant="outline" disabled={clearing || !hasDemo}>
            <Trash2 className="h-4 w-4" /> {clearing ? "Apagando…" : "Apagar demonstração"}
          </Button>
        </form>
      </div>
      {msg.ok && <p className="text-xs text-ok">{msg.ok}</p>}
      {msg.error && <p className="text-xs text-bad">{msg.error}</p>}
    </div>
  );
}
