import { NextResponse } from "next/server";
import { loadLiveCase } from "@/lib/liveCase";

export async function GET() {
  const liveCase = loadLiveCase();
  return NextResponse.json({ case: liveCase });
}
