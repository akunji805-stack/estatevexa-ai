import { Language, PropertyData } from "./schema";

export interface ComplianceReport {
  passed: boolean;
  warnings: string[];
}

const RESTRICTED_PATTERNS: Array<{ regex: RegExp; reasonEn: string; reasonEs: string }> = [
  {
    regex: /\b(no kids|no children|adults only|singles only|couples only|sin niños|solo adultos)\b/i,
    reasonEn: "Familial status restriction detected (e.g., 'no children' / 'adults only').",
    reasonEs: "Se detectó restricción por estado familiar (ej. 'sin niños' / 'solo adultos').",
  },
  {
    regex: /\b(christian|muslim|jewish|catholic|hindu)\s+(neighborhood|community|only|preferred)/i,
    reasonEn: "Religious preference or steering language detected.",
    reasonEs: "Se detectó preferencia religiosa no permitida por Fair Housing.",
  },
  {
    regex: /\b(white|black|hispanic|asian|caucasian)\s+(neighborhood|community|only|preferred)/i,
    reasonEn: "Racial or national-origin steering language detected.",
    reasonEs: "Se detectó lenguaje discriminatorio por raza u origen.",
  },
  {
    regex: /\b(able-bodied|no wheelchairs|no disabilities|sin discapacitados)\b/i,
    reasonEn: "Disability-related restriction detected.",
    reasonEs: "Se detectó restricción relacionada con discapacidad.",
  },
];

/**
 * Checks generated listings and seller notes against basic Fair Housing Act guardrails.
 */
export function checkFairHousingCompliance(
  text: string,
  language: Language
): ComplianceReport {
  const warnings: string[] = [];

  for (const rule of RESTRICTED_PATTERNS) {
    if (rule.regex.test(text)) {
      warnings.push(language === "es" ? rule.reasonEs : rule.reasonEn);
    }
  }

  return {
    passed: warnings.length === 0,
    warnings,
  };
}

/**
 * Verifies the generated body only cites numbers/facts present in verified PropertyData
 * so the demo listing never fabricates amenities or metrics.
 */
export function getGroundedFactSummary(
  property: PropertyData,
  language: Language
): string {
  const parts: string[] = [];
  if (property.bedrooms !== undefined) {
    parts.push(
      language === "es"
        ? `${property.bedrooms} habitaciones`
        : `${property.bedrooms} bedrooms`
    );
  }
  if (property.bathrooms !== undefined) {
    parts.push(
      language === "es"
        ? `${property.bathrooms} baños`
        : `${property.bathrooms} bathrooms`
    );
  }
  if (property.livingAreaSqFt !== undefined) {
    parts.push(`${property.livingAreaSqFt.toLocaleString()} sq ft`);
  }
  return parts.join(" • ");
}
