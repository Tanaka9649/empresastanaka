import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, safeEqual, verifySessionToken } from "@/lib/auth";

const PUBLIC_PATHS = ["/login"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Webhooks do n8n: autenticados só pelo header secreto
  if (pathname.startsWith("/api/webhooks/")) {
    const expected = process.env.WEBHOOK_SECRET;
    const got = req.headers.get("x-webhook-secret") ?? "";
    if (!expected || !safeEqual(got, expected)) {
      return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
    }
    return NextResponse.next();
  }

  const isPublic = PUBLIC_PATHS.includes(pathname);
  const authed = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);

  if (isPublic) {
    if (authed) return NextResponse.redirect(new URL("/", req.url));
    return NextResponse.next();
  }

  if (!authed) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
    }
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|logos/).*)"],
};
