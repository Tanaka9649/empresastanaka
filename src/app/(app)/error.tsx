"use client";

import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const dbMissing = error.message?.includes("DATABASE_URL");
  return (
    <div className="mx-auto max-w-lg rounded-lg border border-border bg-card p-6 text-center shadow-sm">
      <h2 className="text-base font-semibold">Não foi possível carregar esta tela</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {dbMissing
          ? "O banco de dados ainda não está configurado. Defina DATABASE_URL nas variáveis de ambiente da Vercel."
          : "Houve um erro ao buscar os dados. Tente novamente em instantes."}
      </p>
      {error.digest && <p className="mt-2 text-[11px] text-muted-foreground">Código: {error.digest}</p>}
      <Button className="mt-4" variant="outline" onClick={reset}>
        Tentar de novo
      </Button>
    </div>
  );
}
