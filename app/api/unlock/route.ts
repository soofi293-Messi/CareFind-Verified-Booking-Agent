import { NextResponse } from "next/server";

const COOKIE_NAME = "carefind_gate";

export async function POST(req: Request) {
  const { passcode } = (await req.json()) as { passcode: string };
  const expected = process.env.DEMO_PASSCODE;

  if (!expected || passcode !== expected) {
    return NextResponse.json({ ok: false, error: "Wrong passcode." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, expected, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30, // 30 days - a demo passcode, not a login session someone needs to re-enter constantly
    path: "/",
  });
  return res;
}
