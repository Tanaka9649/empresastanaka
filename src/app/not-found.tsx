import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-sm font-semibold">Página não encontrada</p>
      <p className="text-xs text-muted-foreground">O endereço não existe ou foi movido.</p>
      <Link href="/" className={buttonClass("outline", "sm", "mt-2")}>
        Voltar ao Hub
      </Link>
    </main>
  );
}
