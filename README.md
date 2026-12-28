# Estatevexa AI — Conversational Real Estate Listing Platform

An AI-powered, flat-fee real estate listing prototype built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Zod**, featuring a **Zero-API-Key Demo Mode**, optional **OpenAI Chat + Realtime Voice WebRTC** integration, bilingual (**English & Spanish**) conversational extraction, and a standalone **no-build local browser demo (`index.html`)**.

## Key Features

- **Bilingual AI-Guided Property Collection (EN / ES):** Extracts structured MLS property data (`address/city/state`, `propertyType`, `bedrooms`, `bathrooms`, `livingAreaSqFt`, `askingPrice`, `yearBuilt`, `garageSpaces`, `amenities`) from natural sentences or contextual replies.
- **Shared AI Architecture for 5 Virtual Representatives:** One shared engine drives five selectable personas (`Alex Vance`, `Sofia Morales`, `Daniel Park`, `Isabella Cruz`, `Michael Sterling`) with independent tone configs, voice profiles, and flat-fee tiers (`$79`–`$179`).
- **Unified Text & Voice Workspace:** Switch seamlessly between Text Mode and Voice Mode while updating the same conversation transcript, structured property record, and token usage stats.
  - **Demo Mode:** Runs 100% locally using the built-in NLP state machine + Browser Web Speech API.
  - **Live OpenAI Mode:** Add `OPENAI_API_KEY` in `.env.local` to enable OpenAI structured JSON completions and client-side `RTCPeerConnection` WebRTC streaming via `/api/realtime/session`.
- **Automated Listing Generation & Compliance:** Generates MLS-ready descriptions grounded strictly in verified fields with Fair Housing compliance checks.
- **Save, Edit, Resume & RESO MLS JSON Preview:** Full CRUD persistence (`data/listings.json`), demo multi-account filtering on `/dashboard`, inline editing, and a live RESO Web API-style MLS JSON export preview.

## Quick Start

### Option 1: Full-Stack Next.js App
```bash
npm install
npm run dev
```
Open `http://localhost:3000`. (Optionally copy `.env.example` to `.env.local` and set `OPENAI_API_KEY` for live OpenAI & Realtime WebRTC.)

### Option 2: Zero-Setup Local Browser Demo
Open `index.html` directly in Chrome or Edge (`file:///.../index.html`) with no Node.js server required.

## Project Structure

- `src/lib/schema.ts` — Zod property schemas, null-safe patch helper, completion calculator, RESO MLS formatter
- `src/lib/representatives.ts` — Shared configuration & system prompts for all 5 virtual representatives
- `src/lib/ai-engine.ts` — Hybrid Demo + OpenAI conversational extractor and listing generator
- `src/lib/compliance.ts` — Fair Housing & fact-grounding guardrails
- `src/lib/storage.ts` — Local JSON persistence with seeded EN/ES drafts
- `src/app/api/*` — Next.js Route Handlers (`/chat`, `/listings`, `/listings/[id]`, `/generate-listing`, `/realtime/session`, `/health`)
- `src/components/*` — Responsive UI for Landing, Dashboard, and Split-Pane Workspace
- `index.html` — Self-contained local browser version
