import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildRepresentativeSystemPrompt,
  REPRESENTATIVES,
} from "@/lib/representatives";
import { LanguageSchema, RepresentativeIdSchema } from "@/lib/schema";

const RealtimeSessionSchema = z.object({
  representativeId: RepresentativeIdSchema.default("sofia"),
  language: LanguageSchema.default("en"),
});

/**
 * Mints an ephemeral OpenAI Realtime session credential when OPENAI_API_KEY is configured,
 * or returns Demo Voice configuration (Browser Web Speech API) when running without keys.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = RealtimeSessionSchema.safeParse(body);
    const repId = parsed.success ? parsed.data.representativeId : "sofia";
    const language = parsed.success ? parsed.data.language : "en";
    const rep = REPRESENTATIVES[repId];

    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json({
        mode: "demo",
        provider: "web-speech-api",
        representativeId: repId,
        voiceConfig: {
          lang: language === "es" ? "es-ES" : "en-US",
          rate: rep.speechRate,
          pitch: rep.speechPitch,
          realtimeVoiceAlias: rep.realtimeVoice,
        },
      });
    }

    const realtimeModel =
      process.env.OPENAI_REALTIME_MODEL?.trim() || "gpt-4o-realtime-preview";

    const response = await fetch(
      "https://api.openai.com/v1/realtime/sessions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: realtimeModel,
          voice: rep.realtimeVoice,
          instructions: buildRepresentativeSystemPrompt(repId, language, "{}"),
        }),
      }
    );

    if (!response.ok) {
      return NextResponse.json({
        mode: "demo",
        provider: "web-speech-api",
        fallbackReason: "OpenAI Realtime session creation failed",
        voiceConfig: {
          lang: language === "es" ? "es-ES" : "en-US",
          rate: rep.speechRate,
          pitch: rep.speechPitch,
          realtimeVoiceAlias: rep.realtimeVoice,
        },
      });
    }

    const sessionData = await response.json();
    return NextResponse.json({
      mode: "openai-realtime",
      session: sessionData,
      voiceConfig: {
        lang: language === "es" ? "es-ES" : "en-US",
        rate: rep.speechRate,
        pitch: rep.speechPitch,
        realtimeVoiceAlias: rep.realtimeVoice,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to initialize voice session" },
      { status: 500 }
    );
  }
}
