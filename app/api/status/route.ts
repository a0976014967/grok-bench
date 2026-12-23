import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    serverKeyConfigured: Boolean(process.env.XAI_API_KEY?.trim()),
    demoMode: true,
  });
}
