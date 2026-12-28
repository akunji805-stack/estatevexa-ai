import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { LanguageSchema, RepresentativeIdSchema } from "@/lib/schema";
import { createNewListing, listAllListings } from "@/lib/storage";

const CreateListingBodySchema = z.object({
  language: LanguageSchema.default("en"),
  representativeId: RepresentativeIdSchema.default("sofia"),
  ownerEmail: z.string().email().optional(),
});

export async function GET(request: NextRequest) {
  const ownerEmail =
    request.nextUrl.searchParams.get("ownerEmail")?.trim() || undefined;
  const listings = await listAllListings(ownerEmail);
  return NextResponse.json({ listings });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = CreateListingBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const listing = await createNewListing(parsed.data);
    return NextResponse.json({ listing }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to create listing" },
      { status: 500 }
    );
  }
}
