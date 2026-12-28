import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { REPRESENTATIVES } from "./representatives";
import {
  formatPropertyTitle,
  Language,
  ListingRecord,
  ListingRecordSchema,
  PropertyData,
  RepresentativeId,
} from "./schema";

const LOCAL_DATA_DIR = path.join(process.cwd(), "data");
const LOCAL_LISTINGS_FILE = path.join(LOCAL_DATA_DIR, "listings.json");
const TMP_DATA_DIR = path.join(os.tmpdir(), "estatevexa-data");
const TMP_LISTINGS_FILE = path.join(TMP_DATA_DIR, "listings.json");

function getActivePaths(): { dir: string; file: string } {
  // Vercel serverless functions have a read-only deployment directory; use /tmp there.
  if (process.env.VERCEL) {
    return { dir: TMP_DATA_DIR, file: TMP_LISTINGS_FILE };
  }
  return { dir: LOCAL_DATA_DIR, file: LOCAL_LISTINGS_FILE };
}

function createSeedListings(): ListingRecord[] {
  const now = new Date();
  const earlier = new Date(now.getTime() - 1000 * 60 * 60 * 5).toISOString();
  const yesterday = new Date(now.getTime() - 1000 * 60 * 60 * 28).toISOString();

  return [
    {
      id: "demo-coral-gables-draft",
      title: "3-Bed Single Family Home in Coral Gables, FL",
      status: "draft",
      language: "en",
      representativeId: "sofia",
      ownerEmail: "homeowner@estatevexa.ai",
      property: {
        city: "Coral Gables",
        state: "FL",
        propertyType: "Single Family Home",
        bedrooms: 3,
        bathrooms: 2,
        yearBuilt: 2016,
        amenities: ["Swimming Pool", "Renovated Kitchen"],
      },
      generatedDescription: null,
      messages: [
        {
          id: "seed-msg-1",
          role: "assistant",
          content: REPRESENTATIVES.sofia.greeting.en,
          timestamp: earlier,
          mode: "text",
        },
        {
          id: "seed-msg-2",
          role: "user",
          content:
            "It's a 3 bedroom, 2 bath single family home in Coral Gables, FL, built in 2016 with a pool and renovated kitchen.",
          timestamp: earlier,
          mode: "text",
        },
        {
          id: "seed-msg-3",
          role: "assistant",
          content:
            "Awesome! I saved Coral Gables, FL, Single Family Home, 3 beds, 2 baths, Built 2016, Swimming Pool, Renovated Kitchen. What's the approximate living area in square feet?",
          timestamp: earlier,
          mode: "text",
          extractedSummary: [
            "Coral Gables, FL",
            "3 beds",
            "2 baths",
            "Built 2016",
            "Swimming Pool",
          ],
        },
      ],
      usageStats: {
        textTurns: 1,
        voiceTurns: 0,
        estimatedTokens: 320,
      },
      createdAt: earlier,
      updatedAt: earlier,
    },
    {
      id: "demo-brickell-condo-es",
      title: "Propiedad de 2 hab. en 1100 Brickell Bay Dr, Miami, FL",
      status: "ready",
      language: "es",
      representativeId: "isabella",
      ownerEmail: "homeowner@estatevexa.ai",
      property: {
        address: "1100 Brickell Bay Dr, Miami, FL",
        city: "Miami",
        state: "FL",
        propertyType: "Condo",
        bedrooms: 2,
        bathrooms: 2.5,
        livingAreaSqFt: 1480,
        askingPrice: 685000,
        yearBuilt: 2020,
        garageSpaces: 1,
        amenities: ["Balcón / Terraza", "Frente al Agua"],
      },
      generatedDescription: {
        headline:
          "Condominio de 2 Habitaciones y 2.5 Baños en 1100 Brickell Bay Dr, Miami, FL",
        body: "Presentamos este excelente condominio ubicado en 1100 Brickell Bay Dr, Miami, FL, que ofrece 2 habitaciones y 2.5 baños con aproximadamente 1,480 pies cuadrados de espacio habitable. Construido en 2020, la propiedad combina funcionalidad y diseño bien aprovechado. Incluye estacionamiento en garaje para 1 vehículo. Entre las características confirmadas por el propietario se destacan: Balcón / Terraza, Frente al Agua. Ofrecido en $685,000. Contáctanos hoy para coordinar una visita privada y recibir la ficha completa del MLS.",
        highlights: [
          "2 Habitaciones • 2.5 Baños",
          "1,480 Pies² Habitables",
          "Año 2020",
          "Garaje para 1 Auto",
          "Precio Solicitado: $685,000",
          "Balcón / Terraza",
          "Frente al Agua",
        ],
        complianceNote:
          "Verificado: Fair Housing + Sin datos inventados (2 habitaciones • 2.5 baños • 1,480 sq ft)",
        generatedAt: yesterday,
      },
      messages: [
        {
          id: "seed-es-1",
          role: "assistant",
          content: REPRESENTATIVES.isabella.greeting.es,
          timestamp: yesterday,
          mode: "text",
        },
        {
          id: "seed-es-2",
          role: "user",
          content:
            "Condominio en 1100 Brickell Bay Dr, Miami, FL, 2 habitaciones, 2.5 baños, 1480 pies cuadrados, construida en 2020, garaje para 1 auto, balcón y frente al agua, precio $685,000.",
          timestamp: yesterday,
          mode: "voice",
        },
      ],
      usageStats: {
        textTurns: 0,
        voiceTurns: 1,
        estimatedTokens: 480,
      },
      createdAt: yesterday,
      updatedAt: yesterday,
    },
  ];
}

function parseListingsJson(raw: string): ListingRecord[] | null {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => ListingRecordSchema.safeParse(item))
        .filter((res) => res.success)
        .map((res) => res.data);
    }
  } catch {
    return null;
  }
  return null;
}

async function ensureStoreFile(): Promise<ListingRecord[]> {
  const { dir, file } = getActivePaths();
  try {
    const raw = await fs.readFile(file, "utf-8");
    const valid = parseListingsJson(raw);
    if (valid) return valid;
  } catch {
    // Active file does not exist yet; check bundled local seed or generate defaults
  }

  let initial = createSeedListings();
  if (file !== LOCAL_LISTINGS_FILE) {
    try {
      const bundledRaw = await fs.readFile(LOCAL_LISTINGS_FILE, "utf-8");
      const bundled = parseListingsJson(bundledRaw);
      if (bundled && bundled.length > 0) {
        initial = bundled;
      }
    } catch {
      // Ignore if no bundled seed file exists
    }
  }

  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(file, JSON.stringify(initial, null, 2), "utf-8");
  } catch {
    // Fallback cleanly in memory if filesystem write fails
  }
  return initial;
}

async function writeStore(listings: ListingRecord[]): Promise<void> {
  const { dir, file } = getActivePaths();
  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(file, JSON.stringify(listings, null, 2), "utf-8");
  } catch {
    await fs.mkdir(TMP_DATA_DIR, { recursive: true });
    await fs.writeFile(
      TMP_LISTINGS_FILE,
      JSON.stringify(listings, null, 2),
      "utf-8"
    );
  }
}

export async function listAllListings(
  ownerEmail?: string
): Promise<ListingRecord[]> {
  const items = await ensureStoreFile();
  const filtered = ownerEmail
    ? items.filter((i) => i.ownerEmail === ownerEmail)
    : items;
  return [...filtered].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function getListingById(
  id: string
): Promise<ListingRecord | null> {
  const items = await ensureStoreFile();
  return items.find((item) => item.id === id) ?? null;
}

export async function createNewListing(params: {
  language: Language;
  representativeId: RepresentativeId;
  ownerEmail?: string;
  initialProperty?: Partial<PropertyData>;
}): Promise<ListingRecord> {
  const items = await ensureStoreFile();
  const now = new Date().toISOString();
  const rep = REPRESENTATIVES[params.representativeId];
  const property: PropertyData = {
    amenities: [],
    ...params.initialProperty,
  };

  const record: ListingRecord = {
    id: `lst-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: formatPropertyTitle(property, params.language),
    status: "draft",
    language: params.language,
    representativeId: params.representativeId,
    ownerEmail: params.ownerEmail ?? "homeowner@estatevexa.ai",
    property,
    generatedDescription: null,
    messages: [
      {
        id: `msg-${Date.now().toString(36)}`,
        role: "assistant",
        content: rep.greeting[params.language],
        timestamp: now,
        mode: "text",
      },
    ],
    usageStats: {
      textTurns: 0,
      voiceTurns: 0,
      estimatedTokens: 0,
    },
    createdAt: now,
    updatedAt: now,
  };

  items.unshift(record);
  await writeStore(items);
  return record;
}

export async function updateListingRecord(
  id: string,
  updater: (current: ListingRecord) => ListingRecord
): Promise<ListingRecord | null> {
  const items = await ensureStoreFile();
  const index = items.findIndex((item) => item.id === id);
  if (index === -1) return null;

  const updated = updater(items[index]);
  updated.updatedAt = new Date().toISOString();
  updated.title = formatPropertyTitle(updated.property, updated.language);

  items[index] = updated;
  await writeStore(items);
  return updated;
}

export async function deleteListingRecord(id: string): Promise<boolean> {
  const items = await ensureStoreFile();
  const next = items.filter((item) => item.id !== id);
  if (next.length === items.length) return false;
  await writeStore(next);
  return true;
}
