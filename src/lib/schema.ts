import { z } from "zod";

export const LanguageSchema = z.enum(["en", "es"]);
export type Language = z.infer<typeof LanguageSchema>;

export const RepresentativeIdSchema = z.enum([
  "alex",
  "sofia",
  "daniel",
  "isabella",
  "michael",
]);
export type RepresentativeId = z.infer<typeof RepresentativeIdSchema>;

export const PropertyTypeSchema = z.enum([
  "Single Family Home",
  "Condo",
  "Townhouse",
  "Multi-Family",
]);
export type PropertyType = z.infer<typeof PropertyTypeSchema>;

export const PropertyDataSchema = z.object({
  address: z.string().trim().min(2).max(200).optional(),
  city: z.string().trim().min(2).max(100).optional(),
  state: z.string().trim().min(2).max(60).optional(),
  propertyType: PropertyTypeSchema.optional(),
  bedrooms: z.number().int().min(0).max(30).optional(),
  bathrooms: z.number().min(0).max(30).optional(),
  livingAreaSqFt: z.number().int().min(100).max(100000).optional(),
  askingPrice: z.number().min(1000).max(250000000).optional(),
  yearBuilt: z.number().int().min(1700).max(2030).optional(),
  garageSpaces: z.number().int().min(0).max(20).optional(),
  amenities: z.array(z.string().trim().min(1).max(80)).default([]),
  sellerNotes: z.string().trim().max(1000).optional(),
});

export type PropertyData = z.infer<typeof PropertyDataSchema>;

/**
 * Patch schema allows explicit `null` values so users can clear previously saved fields.
 */
export const PropertyPatchSchema = z.object({
  address: z.string().trim().min(2).max(200).nullish(),
  city: z.string().trim().min(2).max(100).nullish(),
  state: z.string().trim().min(2).max(60).nullish(),
  propertyType: PropertyTypeSchema.nullish(),
  bedrooms: z.number().int().min(0).max(30).nullish(),
  bathrooms: z.number().min(0).max(30).nullish(),
  livingAreaSqFt: z.number().int().min(100).max(100000).nullish(),
  askingPrice: z.number().min(1000).max(250000000).nullish(),
  yearBuilt: z.number().int().min(1700).max(2030).nullish(),
  garageSpaces: z.number().int().min(0).max(20).nullish(),
  amenities: z.array(z.string().trim().min(1).max(80)).optional(),
  sellerNotes: z.string().trim().max(1000).nullish(),
});

export type PropertyPatch = z.infer<typeof PropertyPatchSchema>;

export function applyPropertyPatch(
  current: PropertyData,
  patch: PropertyPatch
): PropertyData {
  const next: PropertyData = {
    ...current,
    amenities: patch.amenities ?? current.amenities,
  };

  const scalarKeys = [
    "address",
    "city",
    "state",
    "propertyType",
    "bedrooms",
    "bathrooms",
    "livingAreaSqFt",
    "askingPrice",
    "yearBuilt",
    "garageSpaces",
    "sellerNotes",
  ] as const;

  for (const key of scalarKeys) {
    if (key in patch) {
      const val = patch[key];
      if (val === null) {
        delete next[key];
      } else if (val !== undefined) {
        (next as Record<string, unknown>)[key] = val;
      }
    }
  }

  return next;
}

export const ChatMessageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  timestamp: z.string(),
  mode: z.enum(["text", "voice"]).default("text"),
  extractedSummary: z.array(z.string()).optional(),
});

export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const GeneratedDescriptionSchema = z.object({
  headline: z.string(),
  body: z.string(),
  highlights: z.array(z.string()),
  complianceNote: z.string(),
  generatedAt: z.string(),
});

export type GeneratedDescription = z.infer<typeof GeneratedDescriptionSchema>;

export const UsageStatsSchema = z.object({
  textTurns: z.number().int().min(0).default(0),
  voiceTurns: z.number().int().min(0).default(0),
  estimatedTokens: z.number().int().min(0).default(0),
});

export type UsageStats = z.infer<typeof UsageStatsSchema>;

export const ListingStatusSchema = z.enum(["draft", "ready", "published"]);
export type ListingStatus = z.infer<typeof ListingStatusSchema>;

export const ListingRecordSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: ListingStatusSchema,
  language: LanguageSchema,
  representativeId: RepresentativeIdSchema,
  ownerEmail: z.string().default("homeowner@estatevexa.ai"),
  property: PropertyDataSchema,
  generatedDescription: GeneratedDescriptionSchema.nullable(),
  messages: z.array(ChatMessageSchema),
  usageStats: UsageStatsSchema.default({
    textTurns: 0,
    voiceTurns: 0,
    estimatedTokens: 0,
  }),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ListingRecord = z.infer<typeof ListingRecordSchema>;

export type PropertyFieldKey =
  | "location"
  | "propertyType"
  | "bedrooms"
  | "bathrooms"
  | "livingAreaSqFt"
  | "askingPrice"
  | "yearBuilt"
  | "garageSpaces"
  | "amenities";

export interface FieldCompletionReport {
  missingRequired: PropertyFieldKey[];
  missingOptional: PropertyFieldKey[];
  completedRequiredCount: number;
  totalRequiredCount: number;
  completionPercent: number;
  isReadyForGeneration: boolean;
}

export function hasLocation(property: PropertyData): boolean {
  return Boolean(property.address || property.city);
}

/**
 * Computes which required and optional MLS fields are still missing.
 * Keeps AI prompting deterministic so the assistant never guesses missing facts.
 */
export function getFieldCompletion(
  property: PropertyData
): FieldCompletionReport {
  const missingRequired: PropertyFieldKey[] = [];
  if (!hasLocation(property)) missingRequired.push("location");
  if (!property.propertyType) missingRequired.push("propertyType");
  if (property.bedrooms === undefined) missingRequired.push("bedrooms");
  if (property.bathrooms === undefined) missingRequired.push("bathrooms");
  if (property.livingAreaSqFt === undefined)
    missingRequired.push("livingAreaSqFt");
  if (property.askingPrice === undefined) missingRequired.push("askingPrice");

  const missingOptional: PropertyFieldKey[] = [];
  if (property.yearBuilt === undefined) missingOptional.push("yearBuilt");
  if (property.garageSpaces === undefined) missingOptional.push("garageSpaces");
  if (!property.amenities || property.amenities.length === 0)
    missingOptional.push("amenities");

  const totalRequiredCount = 6;
  const completedRequiredCount = totalRequiredCount - missingRequired.length;
  const optionalCompleted = 3 - missingOptional.length;

  const completionPercent = Math.round(
    (completedRequiredCount / totalRequiredCount) * 80 +
      (optionalCompleted / 3) * 20
  );

  return {
    missingRequired,
    missingOptional,
    completedRequiredCount,
    totalRequiredCount,
    completionPercent,
    isReadyForGeneration: missingRequired.length === 0,
  };
}

export function formatPropertyTitle(
  property: PropertyData,
  language: Language
): string {
  const locationParts = [property.city, property.state].filter(Boolean);
  const locationText =
    property.address ||
    (locationParts.length > 0 ? locationParts.join(", ") : "");

  if (property.bedrooms !== undefined && locationText) {
    const bedWord =
      property.bedrooms === 0
        ? language === "es"
          ? "Estudio"
          : "Studio"
        : language === "es"
        ? `Propiedad de ${property.bedrooms} hab.`
        : `${property.bedrooms}-Bed ${property.propertyType ?? "Home"}`;
    return language === "es"
      ? `${bedWord} en ${locationText}`
      : `${bedWord} in ${locationText}`;
  }
  if (locationText) {
    return language === "es"
      ? `Propiedad en ${locationText}`
      : `Property in ${locationText}`;
  }
  return language === "es" ? "Borrador de Propiedad" : "Untitled Property Draft";
}

/**
 * Generates a RESO Web API-inspired MLS export object showing integration readiness.
 */
export function buildResoMlsPayload(
  listing: ListingRecord,
  flatFeeUsd: number
) {
  return {
    StandardStatus:
      listing.status === "published" ? "Active" : "Incomplete",
    ListingId: listing.id,
    ListPrice: listing.property.askingPrice ?? null,
    PropertyType: listing.property.propertyType ?? null,
    UnparsedAddress:
      listing.property.address ||
      [listing.property.city, listing.property.state].filter(Boolean).join(", ") ||
      null,
    City: listing.property.city ?? null,
    StateOrProvince: listing.property.state ?? null,
    BedroomsTotal: listing.property.bedrooms ?? null,
    BathroomsTotalDecimal: listing.property.bathrooms ?? null,
    LivingArea: listing.property.livingAreaSqFt ?? null,
    YearBuilt: listing.property.yearBuilt ?? null,
    GarageSpaces: listing.property.garageSpaces ?? null,
    InteriorOrExteriorFeatures: listing.property.amenities,
    PublicRemarks: listing.generatedDescription?.body ?? null,
    Language: listing.language,
    BrokerageServiceTier: {
      RepresentativeId: listing.representativeId,
      FlatFeeUSD: flatFeeUsd,
    },
    UpdatedTimestamp: listing.updatedAt,
  };
}
