import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateListingDescription } from "@/lib/ai-engine";
import { getFieldCompletion } from "@/lib/schema";
import { getListingById, updateListingRecord } from "@/lib/storage";

const GenerateRequestSchema = z.object({
  listingId: z.string().min(1),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = GenerateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Missing listingId" },
        { status: 400 }
      );
    }

    const existing = await getListingById(parsed.data.listingId);
    if (!existing) {
      return NextResponse.json({ error: "Listing not found" }, { status: 404 });
    }

    const completion = getFieldCompletion(existing.property);
    if (!completion.isReadyForGeneration) {
      return NextResponse.json(
        {
          error: "Required property fields are still incomplete",
          missingRequired: completion.missingRequired,
        },
        { status: 400 }
      );
    }

    const { description, engineMode } = await generateListingDescription({
      property: existing.property,
      language: existing.language,
      representativeId: existing.representativeId,
    });

    const updated = await updateListingRecord(existing.id, (current) => ({
      ...current,
      generatedDescription: description,
      status: current.status === "published" ? "published" : "ready",
    }));

    return NextResponse.json({
      listing: updated,
      description,
      engineMode,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to generate listing description" },
      { status: 500 }
    );
  }
}
