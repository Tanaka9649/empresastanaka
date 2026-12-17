import { NextResponse, type NextRequest } from "next/server";
import { CLIENT_COOKIE, SESSION_COOKIE, TEAM_COOKIE, safeEqual, verifyClientSessionToken, verifySessionToken, verifyTeamSessionToken } from "@/lib/auth";

const PUBLIC_PATHS = ["/login", "/api/auth/login", "/api/auth/logout", "/privacidade", "/termos", "/api/tiktok/callback"];

/** Área da equipe: só o Estúdio de vídeo e as APIs dele (permissões conferidas em cada rota) */
const isTeamArea = (p: string) => p === "/estudio" || p.startsWith("/estudio/") || p === "/api/esteira" || p === "/api/esteira/fluxos" || p === "/api/esteira/modelos" || p === "/api/esteira/capa-upload" || p === "/api/auth/logout";

/** Acesso "Marketing" da equipe: tudo do marketing, nada dos dados das empresas da base (Hub, empresas, configurações) */
const isMarketingArea = (p: string) =>
  isTeamArea(p) || p === "/videos" || p.startsWith("/videos/") || p === "/api/videos" || p.startsWith("/api/videos/") ||
  p === "/landing-tangent" || p.startsWith("/landing-tangent/") || p === "/conexoes";

/** Área permitida para o login de cliente: só o CRM de leads dele */
const isClientArea = (p: string) => p === "/portal" || p.startsWith("/portal/") || p.startsWith("/api/pacientes/");

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // Arquivos de verificação de domínio (TikTok etc.)
  if (/^\/tiktok[A-Za-z0-9]+\.txt$/.test(pathname)) return NextResponse.next();
  if (pathname.startsWith("/tangent/") || pathname === "/api/tangent/evento") return NextResponse.next();

  // Worker de vídeo do PC: autenticado pelo token dentro da própria rota
  if (pathname.startsWith("/api/esteira/worker/") || pathname === "/api/esteira/upload") return NextResponse.next();
  // motor do Atendimento na VPS: autenticado pelo token próprio dentro da rota
  if (pathname.startsWith("/api/atendimento/motor/") || pathname === "/downloads/atendimento-motor.zip") return NextResponse.next();

  // Webhooks do n8n: autenticados só pelo header secreto
  if (pathname.startsWith("/api/webhooks/")) {
    const expected = process.env.WEBHOOK_SECRET;
    const got = req.headers.get("x-webhook-secret") ?? "";
    if (!expected || !safeEqual(got, expected)) {
      return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
    }
    return NextResponse.next();
  }

  const isOwner = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (isOwner) {
    if (pathname === "/login" || pathname.startsWith("/portal")) return NextResponse.redirect(new URL("/", req.url));
    return NextResponse.next();
  }

  // Daqui para baixo: quem não é o dono. Server actions (header next-action) são só do dono.
  if (req.headers.has("next-action")) {
    return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
  }

  const team = await verifyTeamSessionToken(req.cookies.get(TEAM_COOKIE)?.value);
  if (team) {
    if (pathname === "/api/auth/logout") return NextResponse.next();
    if (team.area === "marketing" ? isMarketingArea(pathname) : isTeamArea(pathname)) return NextResponse.next();
    if (pathname === "/api/auth/login") return NextResponse.next();
    if (pathname.startsWith("/api/")) return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
    return NextResponse.redirect(new URL("/estudio", req.url));
  }

  const client = await verifyClientSessionToken(req.cookies.get(CLIENT_COOKIE)?.value);

  if (PUBLIC_PATHS.includes(pathname)) {
    if (client && pathname === "/login") return NextResponse.redirect(new URL("/portal", req.url));
    return NextResponse.next();
  }

  if (client) {
    if (isClientArea(pathname)) return NextResponse.next();
    if (pathname.startsWith("/api/")) return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
    return NextResponse.redirect(new URL("/portal", req.url));
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
  }
  const url = new URL("/login", req.url);
  if (pathname !== "/") url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|logos/).*)"],
};
