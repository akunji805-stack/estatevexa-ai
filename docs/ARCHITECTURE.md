# Estatevexa AI — Learning & Architecture Guide

This prototype implements an end-to-end **AI-Powered Flat-Fee Real Estate Listing Platform** designed to work immediately in **Zero-API-Key Demo Mode** and upgrade seamlessly when `OPENAI_API_KEY` is added to `.env.local`.

## Module-by-Module Map

1. **Structured Property Schema & Deterministic Validation (`src/lib/schema.ts`)**
   - Uses `zod` to enforce clean types (`bedrooms`, `bathrooms`, `livingAreaSqFt`, `askingPrice`, `yearBuilt`, `garageSpaces`, `amenities`).
   - `getFieldCompletion()` computes required vs. optional MLS field completion so the AI never guesses missing values.

2. **Shared AI Architecture for 5 Virtual Representatives (`src/lib/representatives.ts`)**
   - All 5 selectable personas (`alex`, `sofia`, `daniel`, `isabella`, `michael`) share the exact same backend engine and database schema.
   - Each persona has its own flat-fee tier (`$79`–`$179`), tone instructions, bilingual greetings, and voice profile (`ash`, `shimmer`, `echo`, `coral`, `alloy`).

3. **Bilingual Support (`src/lib/i18n.ts`)**
   - Full English (`en`) and Spanish (`es`) localization across UI labels, quick samples, field names, AI extraction, and generated listing descriptions.

4. **Fair Housing & Anti-Hallucination Guardrails (`src/lib/compliance.ts`)**
   - Checks generated and edited descriptions for Fair Housing compliance and grounds summaries strictly in verified `PropertyData`.

5. **Hybrid AI Brain — Demo Mode + Live OpenAI (`src/lib/ai-engine.ts`)**
   - **Demo Mode (No API Key):** Natural language extractor + guided state-machine Q&A + persona-aware listing generator.
   - **OpenAI Mode:** Automatically activates when `OPENAI_API_KEY` is present in `.env.local`.

6. **Real-Time Voice & Text Workspace (`src/components/WorkspaceClient.tsx` + `src/app/api/realtime/session/route.ts`)**
   - Text Mode and Voice Mode update the exact same conversation history and database record.
   - Voice Mode uses Browser Web Speech API in Demo Mode and mints ephemeral OpenAI Realtime session credentials when `OPENAI_API_KEY` is set.

7. **Persistence: Save, Edit & Resume (`src/lib/storage.ts` + `src/app/api/listings/*`)**
   - Stores drafts and completed listings in `data/listings.json` (auto-seeded with sample English & Spanish listings).
