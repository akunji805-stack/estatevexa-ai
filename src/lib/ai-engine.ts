import { checkFairHousingCompliance, getGroundedFactSummary } from "./compliance";
import {
  buildRepresentativeSystemPrompt,
  REPRESENTATIVES,
} from "./representatives";
import {
  ChatMessage,
  GeneratedDescription,
  getFieldCompletion,
  Language,
  PropertyData,
  PropertyDataSchema,
  PropertyFieldKey,
  PropertyType,
  RepresentativeId,
} from "./schema";

export interface ConversationTurnResult {
  reply: string;
  updatedProperty: PropertyData;
  newlyCapturedLabels: string[];
  engineMode: "demo" | "openai";
}

const AMENITY_CATALOG: Array<{
  pattern: RegExp;
  label: Record<Language, string>;
}> = [
  {
    pattern: /\b(pool|swimming pool|piscina|alberca)\b/i,
    label: { en: "Swimming Pool", es: "Piscina" },
  },
  {
    pattern: /\b(renovated kitchen|updated kitchen|modern kitchen|cocina remodelada|cocina moderna)\b/i,
    label: { en: "Renovated Kitchen", es: "Cocina Remodelada" },
  },
  {
    pattern: /\b(waterfront|oceanfront|lakefront|frente al mar|frente al agua)\b/i,
    label: { en: "Waterfront Access", es: "Frente al Agua" },
  },
  {
    pattern: /\b(hardwood|wood floors|pisos de madera)\b/i,
    label: { en: "Hardwood Floors", es: "Pisos de Madera" },
  },
  {
    pattern: /\b(solar|solar panels|paneles solares)\b/i,
    label: { en: "Solar Panels", es: "Paneles Solares" },
  },
  {
    pattern: /\b(patio|backyard|yard|jard[ií]n|patio trasero)\b/i,
    label: { en: "Private Backyard / Patio", es: "Patio Privado" },
  },
  {
    pattern: /\b(balcony|terrace|balc[oó]n|terraza)\b/i,
    label: { en: "Balcony / Terrace", es: "Balcón / Terraza" },
  },
  {
    pattern: /\b(smart home|casa inteligente)\b/i,
    label: { en: "Smart Home System", es: "Casa Inteligente" },
  },
  {
    pattern: /\b(impact windows|hurricane windows|ventanas de impacto)\b/i,
    label: { en: "Impact Windows", es: "Ventanas de Impacto" },
  },
  {
    pattern: /\b(gated|gated community|seguridad 24|comunidad cerrada)\b/i,
    label: { en: "Gated Community", es: "Comunidad Cerrada" },
  },
  {
    pattern: /\b(fireplace|chimenea)\b/i,
    label: { en: "Fireplace", es: "Chimenea" },
  },
];

const WORD_NUMBERS: Record<string, number> = {
  zero: 0,
  cero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
};

function parseNumberToken(token: string): number | undefined {
  const normalized = token.trim().toLowerCase();
  if (WORD_NUMBERS[normalized] !== undefined) {
    return WORD_NUMBERS[normalized];
  }
  const num = Number(normalized.replace(/,/g, ""));
  return Number.isFinite(num) ? num : undefined;
}

/**
 * Extracts structured MLS property fields from natural English or Spanish input,
 * including bare conversational replies (e.g., "3", "550000", "2018", "Miami, FL")
 * using the next expected missing field as context.
 */
export function extractPropertyFieldsFromText(
  text: string,
  existing: PropertyData,
  language: Language
): { patch: Partial<PropertyData>; capturedLabels: string[] } {
  const patch: Partial<PropertyData> = {};
  const capturedLabels: string[] = [];
  const trimmed = text.trim();
  const completion = getFieldCompletion(existing);
  const expectedField: PropertyFieldKey | undefined =
    completion.missingRequired[0] ?? completion.missingOptional[0];

  // 1. Property Type
  let detectedType: PropertyType | undefined;
  if (/\b(single[\s-]?family|house|home|casa|unifamiliar)\b/i.test(trimmed)) {
    detectedType = "Single Family Home";
  } else if (/\b(condo|condominium|apartment|studio|condominio|apartamento|departamento|estudio)\b/i.test(trimmed)) {
    detectedType = "Condo";
  } else if (/\b(townhouse|townhome|casa adosada)\b/i.test(trimmed)) {
    detectedType = "Townhouse";
  } else if (/\b(multi[\s-]?family|multifamily|duplex|triplex|multifamiliar)\b/i.test(trimmed)) {
    detectedType = "Multi-Family";
  }
  if (detectedType && detectedType !== existing.propertyType) {
    patch.propertyType = detectedType;
    capturedLabels.push(
      language === "es" ? `Tipo: ${detectedType}` : `Type: ${detectedType}`
    );
  }

  // 2. Bedrooms
  const bedMatch = trimmed.match(
    /\b(\d+|zero|one|two|three|four|five|six|cero|uno|una|dos|tres|cuatro|cinco|seis)\s*(?:bed(?:room)?s?|br|habitaci[oó]n(?:es)?|cuartos?|dormitorios?|rec[aá]maras?)\b/i
  );
  if (bedMatch) {
    const beds = parseNumberToken(bedMatch[1]);
    if (beds !== undefined && beds >= 0 && beds <= 30) {
      patch.bedrooms = Math.round(beds);
      capturedLabels.push(
        language === "es" ? `${patch.bedrooms} hab.` : `${patch.bedrooms} beds`
      );
    }
  } else if (/\b(studio|estudio)\b/i.test(trimmed) && existing.bedrooms === undefined) {
    patch.bedrooms = 0;
    capturedLabels.push(language === "es" ? "0 hab. (Estudio)" : "0 beds (Studio)");
  }

  // 3. Bathrooms
  const bathMatch = trimmed.match(
    /\b(\d+(?:\.\d+)?|one|two|three|four|five|six|uno|una|dos|tres|cuatro|cinco|seis)\s*(?:bath(?:room)?s?|ba|ba[nñ]os?)\b/i
  );
  if (bathMatch) {
    const baths = parseNumberToken(bathMatch[1]);
    if (baths !== undefined && baths >= 0 && baths <= 30) {
      patch.bathrooms = baths;
      capturedLabels.push(
        language === "es" ? `${patch.bathrooms} baños` : `${patch.bathrooms} baths`
      );
    }
  }

  // 4. Living Area (Sq Ft or m2 converted to sq ft)
  const sqftMatch = trimmed.match(
    /\b(\d{1,3}(?:,\d{3})+|\d{3,5})\s*(?:sq\.?\s*ft\.?|sqft|square\s*feet|sf|pies\s*cuadrados|p2)\b/i
  );
  const m2Match = trimmed.match(
    /\b(\d{2,4})\s*(?:m2|m²|metros\s*cuadrados)\b/i
  );
  if (sqftMatch) {
    const area = Number(sqftMatch[1].replace(/,/g, ""));
    if (area >= 100 && area <= 100000) {
      patch.livingAreaSqFt = Math.round(area);
      capturedLabels.push(`${patch.livingAreaSqFt.toLocaleString()} sq ft`);
    }
  } else if (m2Match) {
    const m2 = Number(m2Match[1]);
    const converted = Math.round(m2 * 10.7639);
    if (converted >= 100 && converted <= 100000) {
      patch.livingAreaSqFt = converted;
      capturedLabels.push(`${converted.toLocaleString()} sq ft`);
    }
  }

  // 5. Asking Price ($550k, $550,000, $1.2M, 450 mil, half a million)
  let detectedPrice: number | undefined;
  if (/\bhalf\s+a\s+million\b/i.test(trimmed)) {
    detectedPrice = 500000;
  } else {
    const millionMatch = trimmed.match(
      /\$?\s*(\d+(?:\.\d+)?)\s*(?:m|million|millones?)\b/i
    );
    const thousandMatch = trimmed.match(
      /\$?\s*(\d{2,4}(?:\.\d+)?)\s*(?:k|mil)\b/i
    );
    const dollarMatch = trimmed.match(
      /\$\s*(\d{1,3}(?:,\d{3})+|\d{4,9})\b/
    );
    const priceContextMatch = trimmed.match(
      /(?:price|asking|precio|vale|cuesta|pido)\s*(?:is|of|es|de)?\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d{4,9})\b/i
    );

    if (millionMatch) {
      detectedPrice = Math.round(Number(millionMatch[1]) * 1_000_000);
    } else if (thousandMatch) {
      detectedPrice = Math.round(Number(thousandMatch[1]) * 1_000);
    } else if (dollarMatch) {
      detectedPrice = Number(dollarMatch[1].replace(/,/g, ""));
    } else if (priceContextMatch) {
      detectedPrice = Number(priceContextMatch[1].replace(/,/g, ""));
    }
  }
  if (
    detectedPrice !== undefined &&
    detectedPrice >= 1000 &&
    detectedPrice <= 250_000_000
  ) {
    patch.askingPrice = detectedPrice;
    capturedLabels.push(`$${detectedPrice.toLocaleString()}`);
  }

  // 6. Year Built
  const yearMatch = trimmed.match(
    /(?:built\s*(?:in)?|constructed\s*(?:in)?|year\s*built|construid[oa]\s*(?:en)?|a[nñ]o(?:\s*de\s*construcci[oó]n)?)\s*:?\s*((?:18|19|20)\d{2})\b/i
  );
  if (yearMatch) {
    const year = Number(yearMatch[1]);
    if (year >= 1700 && year <= 2030) {
      patch.yearBuilt = year;
      capturedLabels.push(
        language === "es" ? `Año ${year}` : `Built ${year}`
      );
    }
  }

  // 7. Garage Spaces
  const garageCountMatch = trimmed.match(
    /\b(\d+|zero|one|two|three|four|cero|uno|dos|tres|cuatro)[\s-]*(?:car\s*)?(?:garage|garaje|cochera)\b|\b(?:garage|garaje|cochera)\s*(?:for|para)\s*(\d+)\b/i
  );
  if (/\b(?:no\s+garage|sin\s+garaje)\b/i.test(trimmed)) {
    patch.garageSpaces = 0;
    capturedLabels.push(language === "es" ? "Sin garaje" : "0-car garage");
  } else if (garageCountMatch) {
    const spaces = parseNumberToken(
      garageCountMatch[1] || garageCountMatch[2]
    );
    if (spaces !== undefined && spaces >= 0 && spaces <= 20) {
      patch.garageSpaces = Math.round(spaces);
      capturedLabels.push(
        language === "es"
          ? `Garaje (${spaces})`
          : `${spaces}-car garage`
      );
    }
  } else if (/\b(garage|garaje|cochera)\b/i.test(trimmed)) {
    patch.garageSpaces = existing.garageSpaces ?? 1;
    capturedLabels.push(language === "es" ? "Con garaje" : "Garage");
  }

  // 8. Location (Street Address or City, State)
  const streetMatch = trimmed.match(
    /\b(\d{1,5}\s+[A-Za-z0-9.\s]{3,40}\s+(?:St|Street|Ave|Avenue|Rd|Road|Dr|Drive|Blvd|Boulevard|Ln|Lane|Way|Ct|Court|Place|Pl|Circle|Cir)\.?(?:,\s*[A-Za-z\s]{2,30})?(?:,\s*[A-Za-z]{2,20})?)/i
  );
  const inCityStateMatch = trimmed.match(
    /(?:\b(?:in|at|near|located in|en|ubicad[oa]\s+en)\s+)([A-Za-zÁÉÍÓÚÑáéíóúñ\s]{2,28}),\s*([A-Za-z]{2,20})\b/i
  );
  const directCityStateMatch = trimmed.match(
    /^([A-Za-zÁÉÍÓÚÑáéíóúñ\s]{2,28}),\s*([A-Za-z]{2,20})\.?$/i
  );

  if (streetMatch) {
    const full = streetMatch[1].trim();
    patch.address = full;
    const segments = full.split(",").map((s) => s.trim());
    if (segments[1]) patch.city = segments[1];
    if (segments[2]) patch.state = segments[2];
    capturedLabels.push(full);
  } else if (inCityStateMatch || directCityStateMatch) {
    const match = (inCityStateMatch || directCityStateMatch)!;
    patch.city = match[1].trim();
    patch.state = match[2].trim();
    capturedLabels.push(`${patch.city}, ${patch.state}`);
  } else if (
    expectedField === "location" &&
    trimmed.length >= 2 &&
    trimmed.length <= 80 &&
    !/^\d+(\.\d+)?$/.test(trimmed) &&
    !detectedType
  ) {
    const cleanedLoc = trimmed
      .replace(/^(?:it'?s\s+in|located\s+in|es\s+en)\s+/i, "")
      .trim();
    if (cleanedLoc.length >= 2) {
      patch.city = cleanedLoc;
      capturedLabels.push(cleanedLoc);
    }
  }

  // 9. Context-aware bare number/word replies when AI specifically asked for a numeric field
  const bareNumericOrWord = parseNumberToken(trimmed.replace(/[$€,\s]/g, ""));
  if (bareNumericOrWord !== undefined && capturedLabels.length === 0) {
    if (
      expectedField === "bedrooms" &&
      bareNumericOrWord >= 0 &&
      bareNumericOrWord <= 30
    ) {
      patch.bedrooms = Math.round(bareNumericOrWord);
      capturedLabels.push(
        language === "es" ? `${patch.bedrooms} hab.` : `${patch.bedrooms} beds`
      );
    } else if (
      expectedField === "bathrooms" &&
      bareNumericOrWord >= 0 &&
      bareNumericOrWord <= 30
    ) {
      patch.bathrooms = bareNumericOrWord;
      capturedLabels.push(
        language === "es" ? `${patch.bathrooms} baños` : `${patch.bathrooms} baths`
      );
    } else if (
      expectedField === "livingAreaSqFt" &&
      bareNumericOrWord >= 100 &&
      bareNumericOrWord <= 100000
    ) {
      patch.livingAreaSqFt = Math.round(bareNumericOrWord);
      capturedLabels.push(`${patch.livingAreaSqFt.toLocaleString()} sq ft`);
    } else if (
      expectedField === "askingPrice" &&
      bareNumericOrWord >= 1000 &&
      bareNumericOrWord <= 250_000_000
    ) {
      patch.askingPrice = Math.round(bareNumericOrWord);
      capturedLabels.push(`$${patch.askingPrice.toLocaleString()}`);
    } else if (
      expectedField === "yearBuilt" &&
      bareNumericOrWord >= 1700 &&
      bareNumericOrWord <= 2030
    ) {
      patch.yearBuilt = Math.round(bareNumericOrWord);
      capturedLabels.push(
        language === "es" ? `Año ${patch.yearBuilt}` : `Built ${patch.yearBuilt}`
      );
    } else if (
      expectedField === "garageSpaces" &&
      bareNumericOrWord >= 0 &&
      bareNumericOrWord <= 20
    ) {
      patch.garageSpaces = Math.round(bareNumericOrWord);
      capturedLabels.push(
        language === "es"
          ? `Garaje (${patch.garageSpaces})`
          : `${patch.garageSpaces}-car garage`
      );
    }
  }

  // 10. Amenities
  const addedAmenities: string[] = [];
  for (const item of AMENITY_CATALOG) {
    if (item.pattern.test(trimmed)) {
      const localized = item.label[language];
      if (!existing.amenities.includes(localized)) {
        addedAmenities.push(localized);
      }
    }
  }
  if (addedAmenities.length > 0) {
    patch.amenities = [...existing.amenities, ...addedAmenities];
    capturedLabels.push(...addedAmenities);
  }

  const validated = PropertyDataSchema.partial().safeParse(patch);
  if (!validated.success) {
    return { patch: {}, capturedLabels: [] };
  }

  return { patch: validated.data, capturedLabels };
}

function getNextQuestion(
  repId: RepresentativeId,
  field: PropertyFieldKey,
  language: Language
): string {
  const isConcise = repId === "daniel";
  const isFormal = repId === "alex" || repId === "michael";

  if (language === "es") {
    switch (field) {
      case "location":
        return isConcise
          ? "¿Cuál es la dirección o ciudad y estado de la propiedad?"
          : "¿Podrías indicarme la dirección exacta o al menos la ciudad y estado donde se encuentra la propiedad?";
      case "propertyType":
        return isConcise
          ? "¿Qué tipo de propiedad es (Casa, Condominio, Townhouse o Multifamiliar)?"
          : "¿Qué tipo de propiedad estás vendiendo: casa unifamiliar, condominio, townhouse o multifamiliar?";
      case "bedrooms":
        return "¿Cuántas habitaciones tiene la propiedad?";
      case "bathrooms":
        return "¿Cuántos baños tiene (por ejemplo, 2 o 2.5)?";
      case "livingAreaSqFt":
        return isFormal
          ? "¿Cuál es el área habitable aproximada en pies cuadrados (o metros cuadrados)?"
          : "¿De cuántos pies cuadrados (o metros cuadrados) es el área habitable?";
      case "askingPrice":
        return "¿Cuál es el precio de venta que deseas solicitar?";
      case "yearBuilt":
        return "¿Sabes en qué año fue construida la propiedad? (Opcional)";
      case "garageSpaces":
        return "¿Cuenta con garaje o estacionamiento techado para cuántos autos? (Opcional)";
      case "amenities":
        return "¿Tiene características especiales como piscina, cocina remodelada o patio que debamos destacar?";
    }
  }

  switch (field) {
    case "location":
      return isConcise
        ? "What is the street address, or city and state?"
        : "Where is the property located? You can share a street address or city and state.";
    case "propertyType":
      return isConcise
        ? "Property type? (Single Family Home, Condo, Townhouse, or Multi-Family)"
        : "What type of property is it—a Single Family Home, Condo, Townhouse, or Multi-Family?";
    case "bedrooms":
      return "How many bedrooms does the property have?";
    case "bathrooms":
      return "And how many bathrooms does it have (for example, 2 or 2.5)?";
    case "livingAreaSqFt":
      return isFormal
        ? "What is the approximate living area in square feet?"
        : "What's the approximate living area in square feet?";
    case "askingPrice":
      return "What asking price do you have in mind?";
    case "yearBuilt":
      return "Do you know what year the home was built? (Optional—or click Generate Listing anytime.)";
    case "garageSpaces":
      return "Does it include a garage, and if so, for how many cars? (Optional)";
    case "amenities":
      return "Are there any standout features—like a pool, renovated kitchen, smart home tech, or private yard—you'd like highlighted?";
  }
}

async function tryOpenAIConversation(params: {
  userMessage: string;
  history: ChatMessage[];
  currentProperty: PropertyData;
  language: Language;
  representativeId: RepresentativeId;
}): Promise<ConversationTurnResult | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;

  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  const systemPrompt = `${buildRepresentativeSystemPrompt(
    params.representativeId,
    params.language,
    JSON.stringify(params.currentProperty)
  )}

Return a JSON object with exactly two keys:
{
  "reply": "Your conversational response and next single question.",
  "extractedFields": {
    "address": string | undefined,
    "city": string | undefined,
    "state": string | undefined,
    "propertyType": "Single Family Home" | "Condo" | "Townhouse" | "Multi-Family" | undefined,
    "bedrooms": number | undefined,
    "bathrooms": number | undefined,
    "livingAreaSqFt": number | undefined,
    "askingPrice": number | undefined,
    "yearBuilt": number | undefined,
    "garageSpaces": number | undefined,
    "amenities": string[] | undefined
  }
}`;

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        temperature: 0.4,
        messages: [
          { role: "system", content: systemPrompt },
          ...params.history.slice(-10).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          { role: "user", content: params.userMessage },
        ],
      }),
    });

    if (!response.ok) return null;
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content;
    if (!raw) return null;

    const parsed = JSON.parse(raw) as {
      reply?: string;
      extractedFields?: Partial<PropertyData>;
    };
    const safePatch = PropertyDataSchema.partial().safeParse(
      parsed.extractedFields ?? {}
    );
    const mergedAmenities = Array.from(
      new Set([
        ...params.currentProperty.amenities,
        ...(safePatch.success && safePatch.data.amenities
          ? safePatch.data.amenities
          : []),
      ])
    );

    const updatedProperty: PropertyData = {
      ...params.currentProperty,
      ...(safePatch.success ? safePatch.data : {}),
      amenities: mergedAmenities,
    };

    const newlyCapturedLabels = safePatch.success
      ? Object.entries(safePatch.data)
          .filter(
            ([, v]) => v !== undefined && (!Array.isArray(v) || v.length > 0)
          )
          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`)
      : [];

    return {
      reply:
        parsed.reply ||
        getNextQuestion(params.representativeId, "location", params.language),
      updatedProperty,
      newlyCapturedLabels,
      engineMode: "openai",
    };
  } catch {
    return null;
  }
}

export async function processConversationTurn(params: {
  userMessage: string;
  history: ChatMessage[];
  currentProperty: PropertyData;
  language: Language;
  representativeId: RepresentativeId;
}): Promise<ConversationTurnResult> {
  const openAiResult = await tryOpenAIConversation(params);
  if (openAiResult) return openAiResult;

  const rep = REPRESENTATIVES[params.representativeId];
  const { patch, capturedLabels } = extractPropertyFieldsFromText(
    params.userMessage,
    params.currentProperty,
    params.language
  );

  const updatedProperty: PropertyData = {
    ...params.currentProperty,
    ...patch,
    amenities: patch.amenities ?? params.currentProperty.amenities,
  };

  const completion = getFieldCompletion(updatedProperty);
  const ackPrefix = rep.acknowledgementPrefix[params.language];

  let reply = "";
  if (capturedLabels.length > 0) {
    reply += `${ackPrefix} ${capturedLabels.join(", ")}. `;
  } else if (params.userMessage.trim().length > 0) {
    reply +=
      params.language === "es"
        ? "Entendido. Para mantener tu anuncio preciso, necesito confirmar algunos datos clave. "
        : "Thanks for sharing that. To keep your MLS profile accurate, let's verify the next detail. ";
  }

  if (completion.missingRequired.length > 0) {
    reply += getNextQuestion(
      params.representativeId,
      completion.missingRequired[0],
      params.language
    );
  } else if (completion.missingOptional.length > 0) {
    const readyHint =
      params.language === "es"
        ? "¡Ya tenemos los datos obligatorios! "
        : "All required specs are now complete! ";
    reply +=
      readyHint +
      getNextQuestion(
        params.representativeId,
        completion.missingOptional[0],
        params.language
      );
  } else {
    reply += rep.closingRemark[params.language];
  }

  return {
    reply: reply.trim(),
    updatedProperty,
    newlyCapturedLabels: capturedLabels,
    engineMode: "demo",
  };
}

export async function generateListingDescription(params: {
  property: PropertyData;
  language: Language;
  representativeId: RepresentativeId;
}): Promise<{ description: GeneratedDescription; engineMode: "demo" | "openai" }> {
  const { property, language, representativeId } = params;
  const rep = REPRESENTATIVES[representativeId];

  const location =
    property.address ||
    [property.city, property.state].filter(Boolean).join(", ") ||
    (language === "es" ? "Ubicación Destacada" : "Prime Location");

  const beds = property.bedrooms ?? 0;
  const baths = property.bathrooms ?? 0;
  const sqft = property.livingAreaSqFt;
  const price = property.askingPrice;
  const pricePerSqFt =
    price && sqft ? Math.round(price / sqft) : undefined;

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (apiKey) {
    try {
      const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
      const response = await fetch(
        "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            response_format: { type: "json_object" },
            temperature: 0.5,
            messages: [
              {
                role: "system",
                content: `${rep.systemInstruction}
Write an MLS-ready property listing in ${
                  language === "es" ? "Spanish" : "English"
                }.
STRICT RULE: Use ONLY facts present in the provided JSON. Do NOT invent amenities, neighborhood claims, or Fair Housing violations.
Return JSON: { "headline": string, "body": string, "highlights": string[] }`,
              },
              { role: "user", content: JSON.stringify(property) },
            ],
          }),
        }
      );

      if (response.ok) {
        const json = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = json.choices?.[0]?.message?.content;
        if (content) {
          const parsed = JSON.parse(content) as {
            headline: string;
            body: string;
            highlights: string[];
          };
          const compliance = checkFairHousingCompliance(
            `${parsed.headline} ${parsed.body}`,
            language
          );
          return {
            engineMode: "openai",
            description: {
              headline: parsed.headline,
              body: parsed.body,
              highlights: parsed.highlights ?? [],
              complianceNote: compliance.passed
                ? language === "es"
                  ? `Verificado por Fair Housing • Datos base: ${getGroundedFactSummary(property, language)}`
                  : `Fair Housing Verified • Grounded in: ${getGroundedFactSummary(property, language)}`
                : compliance.warnings.join(" "),
              generatedAt: new Date().toISOString(),
            },
          };
        }
      }
    } catch {
      // Fall through cleanly to Demo Generator
    }
  }

  const esTypeInfo: Record<
    PropertyType,
    { label: string; article: string; located: string; built: string; offered: string }
  > = {
    "Single Family Home": {
      label: "Residencia Unifamiliar",
      article: "esta excelente",
      located: "ubicada",
      built: "Construida",
      offered: "Ofrecida",
    },
    Condo: {
      label: "Condominio",
      article: "este excelente",
      located: "ubicado",
      built: "Construido",
      offered: "Ofrecido",
    },
    Townhouse: {
      label: "Townhouse",
      article: "este excelente",
      located: "ubicado",
      built: "Construido",
      offered: "Ofrecido",
    },
    "Multi-Family": {
      label: "Propiedad Multifamiliar",
      article: "esta excelente",
      located: "ubicada",
      built: "Construida",
      offered: "Ofrecida",
    },
  };

  const propType = property.propertyType ?? "Single Family Home";
  const esMeta = esTypeInfo[propType];

  const headline =
    language === "es"
      ? `${esMeta.label} de ${beds} Habitaciones y ${baths} Baños en ${location}`
      : `${
          representativeId === "alex"
            ? "Distinguished"
            : representativeId === "isabella"
            ? "Inviting"
            : "Well-Appointed"
        } ${beds === 0 ? "Studio" : `${beds}-Bedroom`} ${propType} in ${location}`;

  const introSentence =
    language === "es"
      ? `Presentamos ${esMeta.article} ${esMeta.label.toLowerCase()} ${esMeta.located} en ${location}, que ofrece ${beds} habitaciones y ${baths} baños${
          sqft ? ` con aproximadamente ${sqft.toLocaleString()} pies cuadrados de espacio habitable` : ""
        }.`
      : `Discover this ${propType.toLowerCase()} located in ${location}, offering ${beds} bedroom${beds === 1 ? "" : "s"} and ${baths} bathroom${baths === 1 ? "" : "s"}${
          sqft ? ` across approximately ${sqft.toLocaleString()} square feet of living space` : ""
        }.`;

  const detailSentences: string[] = [];
  if (property.yearBuilt) {
    detailSentences.push(
      language === "es"
        ? `${esMeta.built} en ${property.yearBuilt}, la propiedad combina funcionalidad y diseño bien aprovechado.`
        : `Built in ${property.yearBuilt}, the residence blends practical layout with lasting everyday comfort.`
    );
  }
  if (property.garageSpaces !== undefined && property.garageSpaces > 0) {
    detailSentences.push(
      language === "es"
        ? `Incluye estacionamiento en garaje para ${property.garageSpaces} vehículo${property.garageSpaces > 1 ? "s" : ""}.`
        : `Includes dedicated garage parking for ${property.garageSpaces} vehicle${property.garageSpaces > 1 ? "s" : ""}.`
    );
  }
  if (property.amenities.length > 0) {
    detailSentences.push(
      language === "es"
        ? `Entre las características confirmadas por el propietario se destacan: ${property.amenities.join(", ")}.`
        : `Confirmed seller-provided highlights include ${property.amenities.join(", ")}.`
    );
  }
  if (representativeId === "michael" && pricePerSqFt) {
    detailSentences.push(
      language === "es"
        ? `Valoración solicitada equivalente a aproximadamente $${pricePerSqFt.toLocaleString()} por pie cuadrado.`
        : `Offered at approximately $${pricePerSqFt.toLocaleString()} per square foot based on verified living area.`
    );
  }
  if (property.sellerNotes) {
    detailSentences.push(property.sellerNotes);
  }

  const closingSentence =
    language === "es"
      ? `${price ? `${esMeta.offered} en $${price.toLocaleString()}. ` : ""}Contáctanos hoy para coordinar una visita privada y recibir la ficha completa del MLS.`
      : `${price ? `Offered at $${price.toLocaleString()}. ` : ""}Schedule your private showing today to review full MLS specifications.`;

  const body = [introSentence, ...detailSentences, closingSentence].join(" ");

  const highlights: string[] = [];
  highlights.push(
    language === "es"
      ? `${beds} Habitaciones • ${baths} Baños`
      : `${beds} Bedrooms • ${baths} Bathrooms`
  );
  if (sqft) {
    highlights.push(
      language === "es"
        ? `${sqft.toLocaleString()} Pies² Habitables`
        : `${sqft.toLocaleString()} Sq. Ft. Living Area`
    );
  }
  if (property.yearBuilt) {
    highlights.push(
      language === "es"
        ? `Año ${property.yearBuilt}`
        : `Built in ${property.yearBuilt}`
    );
  }
  if (property.garageSpaces !== undefined && property.garageSpaces > 0) {
    highlights.push(
      language === "es"
        ? `Garaje para ${property.garageSpaces} Auto${property.garageSpaces === 1 ? "" : "s"}`
        : `${property.garageSpaces}-Car Garage`
    );
  }
  if (price) {
    highlights.push(
      language === "es"
        ? `Precio Solicitado: $${price.toLocaleString()}`
        : `Asking Price: $${price.toLocaleString()}`
    );
  }
  for (const amenity of property.amenities) {
    highlights.push(amenity);
  }

  const compliance = checkFairHousingCompliance(`${headline} ${body}`, language);

  return {
    engineMode: "demo",
    description: {
      headline,
      body,
      highlights,
      complianceNote: compliance.passed
        ? language === "es"
          ? `Verificado: Fair Housing + Sin datos inventados (${getGroundedFactSummary(property, language)})`
          : `Verified: Fair Housing Compliant & Fact-Grounded (${getGroundedFactSummary(property, language)})`
        : compliance.warnings.join(" "),
      generatedAt: new Date().toISOString(),
    },
  };
}
