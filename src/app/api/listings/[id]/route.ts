import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkFairHousingCompliance } from "@/lib/compliance";
import { REPRESENTATIVES } from "@/lib/representatives";
import {
  applyPropertyPatch,
  GeneratedDescriptionSchema,
  getFieldCompletion,
  LanguageSchema,
  ListingStatusSchema,
  PropertyPatchSchema,
  RepresentativeIdSchema,
} from "@/lib/schema";
import {
  deleteListingRecord,
  getListingById,
  updateListingRecord,
} from "@/lib/storage";

const PatchListingSchema = z.object({
  language: LanguageSchema.optional(),
  representativeId: RepresentativeIdSchema.optional(),
  status: ListingStatusSchema.optional(),
  property: PropertyPatchSchema.optional(),
  generatedDescription: GeneratedDescriptionSchema.nullable().optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const listing = await getListingById(id);
  if (!listing) {
    return NextResponse.json({ error: "Listing not found" }, { status: 404 });
  }
  return NextResponse.json({ listing });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    const body = await request.json();
    const parsed = PatchListingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await updateListingRecord(id, (current) => {
      const nextLanguage = parsed.data.language ?? current.language;
      const nextRepId = parsed.data.representativeId ?? current.representativeId;
      const nextProperty = parsed.data.property
        ? applyPropertyPatch(current.property, parsed.data.property)
        : current.property;

      let nextDescription =
        parsed.data.generatedDescription !== undefined
          ? parsed.data.generatedDescription
          : current.generatedDescription;

      if (nextDescription) {
        const compliance = checkFairHousingCompliance(
          `${nextDescription.headline} ${nextDescription.body}`,
          nextLanguage
        );
        nextDescription = {
          ...nextDescription,
          complianceNote: compliance.passed
            ? nextLanguage === "es"
              ? "Verificado: Fair Housing"
              : "Verified: Fair Housing Compliant"
            : compliance.warnings.join(" "),
        };
      }

      const completion = getFieldCompletion(nextProperty);
      const nextStatus =
        parsed.data.status ??
        (current.status === "published"
          ? "published"
          : completion.isReadyForGeneration
          ? "ready"
          : "draft");

      const nextMessages = [...current.messages];
      if (
        parsed.data.representativeId &&
        parsed.data.representativeId !== current.representativeId
      ) {
        const newRep = REPRESENTATIVES[nextRepId];
        nextMessages.push({
          id: `msg-${Date.now().toString(36)}-rep`,
          role: "assistant",
          mode: "text",
          timestamp: new Date().toISOString(),
          content:
            nextLanguage === "es"
              ? `Ahora estás conversando con ${newRep.name} (${newRep.toneLabel.es}). Continuemos exactamente donde lo dejaste.`
              : `You are now connected with ${newRep.name} (${newRep.toneLabel.en}). Let's pick up right where you left off.`,
        });
      }

      return {
        ...current,
        language: nextLanguage,
        representativeId: nextRepId,
        property: nextProperty,
        generatedDescription: nextDescription,
        status: nextStatus,
        messages: nextMessages,
      };
    });

    if (!updated) {
      return NextResponse.json({ error: "Listing not found" }, { status: 404 });
    }
    return NextResponse.json({ listing: updated });
  } catch {
    return NextResponse.json(
      { error: "Failed to update listing" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = await deleteListingRecord(id);
  if (!deleted) {
    return NextResponse.json({ error: "Listing not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
