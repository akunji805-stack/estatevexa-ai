import { NextResponse } from "next/server";

export async function GET() {
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
  return NextResponse.json({
    ok: true,
    engineMode: hasOpenAI ? "openai" : "demo",
    realtimeSupported: hasOpenAI,
    storageMode: "local-json",
  });
}
