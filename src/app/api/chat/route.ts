import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { processConversationTurn } from "@/lib/ai-engine";
import {
  getFieldCompletion,
  LanguageSchema,
  RepresentativeIdSchema,
} from "@/lib/schema";
import { getListingById, updateListingRecord } from "@/lib/storage";

const ChatRequestSchema = z.object({
  listingId: z.string().min(1),
  message: z.string().trim().min(1).max(2000),
  mode: z.enum(["text", "voice"]).default("text"),
  language: LanguageSchema.optional(),
  representativeId: RepresentativeIdSchema.optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = ChatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid chat request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existing = await getListingById(parsed.data.listingId);
    if (!existing) {
      return NextResponse.json({ error: "Listing not found" }, { status: 404 });
    }

    const activeLanguage = parsed.data.language ?? existing.language;
    const activeRep = parsed.data.representativeId ?? existing.representativeId;

    const result = await processConversationTurn({
      userMessage: parsed.data.message,
      history: existing.messages,
      currentProperty: existing.property,
      language: activeLanguage,
      representativeId: activeRep,
    });

    const now = new Date().toISOString();
    const userMsgId = `msg-${Date.now().toString(36)}-u`;
    const aiMsgId = `msg-${Date.now().toString(36)}-a`;

    const completion = getFieldCompletion(result.updatedProperty);
    const addedTokens = Math.max(
      40,
      Math.round((parsed.data.message.length + result.reply.length) / 3.5)
    );

    const updated = await updateListingRecord(existing.id, (current) => ({
      ...current,
      language: activeLanguage,
      representativeId: activeRep,
      property: result.updatedProperty,
      status:
        current.status === "published"
          ? "published"
          : completion.isReadyForGeneration
          ? "ready"
          : "draft",
      usageStats: {
        textTurns:
          (current.usageStats?.textTurns ?? 0) +
          (parsed.data.mode === "text" ? 1 : 0),
        voiceTurns:
          (current.usageStats?.voiceTurns ?? 0) +
          (parsed.data.mode === "voice" ? 1 : 0),
        estimatedTokens:
          (current.usageStats?.estimatedTokens ?? 0) + addedTokens,
      },
      messages: [
        ...current.messages,
        {
          id: userMsgId,
          role: "user",
          content: parsed.data.message,
          timestamp: now,
          mode: parsed.data.mode,
        },
        {
          id: aiMsgId,
          role: "assistant",
          content: result.reply,
          timestamp: new Date().toISOString(),
          mode: parsed.data.mode,
          extractedSummary:
            result.newlyCapturedLabels.length > 0
              ? result.newlyCapturedLabels
              : undefined,
        },
      ],
    }));

    return NextResponse.json({
      listing: updated,
      reply: result.reply,
      newlyCapturedLabels: result.newlyCapturedLabels,
      engineMode: result.engineMode,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to process AI conversation turn" },
      { status: 500 }
    );
  }
}
