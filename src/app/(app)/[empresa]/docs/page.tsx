import { redirect } from "next/navigation";

/** Os documentos agora ficam dentro da página de cada cliente */
export default async function DocsRedirect({ params }: { params: Promise<{ empresa: string }> }) {
  const { empresa } = await params;
  redirect(`/${empresa}/clientes`);
}
