import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Lightweight passcode gate - not real security, just a deterrent against random visitors
// or bots hitting the public URL and spending real Anthropic API credit. Runs before every
// page AND every API route (Next.js Proxy - the renamed "middleware" convention as of
// Next.js v16, see node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md),
// so it can't be bypassed by calling an API route directly instead of using the UI.
//
// Gated by an env var, DEMO_PASSCODE, set in Vercel's dashboard (and optionally a local
// .env.local for testing) - never committed to the repo. If it's not set at all, the gate
// is skipped entirely, so local dev without a .env.local still works normally.
const COOKIE_NAME = "carefind_gate";
const PUBLIC_PATHS = ["/enter-passcode", "/api/unlock"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.includes(pathname)) return NextResponse.next();

  const expected = process.env.DEMO_PASSCODE;
  if (!expected) return NextResponse.next();

  const cookie = request.cookies.get(COOKIE_NAME)?.value;
  if (cookie === expected) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ ok: false, error: "Locked - enter the passcode first." }, { status: 401 });
  }

  const url = request.nextUrl.clone();
  url.pathname = "/enter-passcode";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
