"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Globe,
  Mic,
  ShieldCheck,
  Sparkles,
  Volume2,
} from "lucide-react";
import { useState } from "react";
import { Navbar } from "./Navbar";
import { UI_TEXT } from "@/lib/i18n";
import { REPRESENTATIVE_LIST } from "@/lib/representatives";
import { Language, RepresentativeId } from "@/lib/schema";

export function LandingClient() {
  const router = useRouter();
  const [language, setLanguage] = useState<Language>("en");
  const [creatingRep, setCreatingRep] = useState<RepresentativeId | null>(null);
  const t = UI_TEXT[language];

  async function handleStartWithRep(repId: RepresentativeId) {
    setCreatingRep(repId);
    try {
      const response = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language, representativeId: repId }),
      });
      const data = await response.json();
      if (data?.listing?.id) {
        router.push(`/workspace/${data.listing.id}`);
        return;
      }
    } finally {
      setCreatingRep(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar language={language} onLanguageChange={setLanguage} />

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-white via-slate-50 to-emerald-50/30">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
            <div className="mx-auto max-w-3xl text-center">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>{t.heroPill}</span>
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.12]">
                {t.heroTitle}
              </h1>

              <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg">
                {t.heroSubtitle}
              </p>

              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <a
                  href="#representatives"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 sm:w-auto"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{t.heroCtaPrimary}</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
                <Link
                  href="/dashboard"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 sm:w-auto"
                >
                  <FileText className="h-4 w-4 text-slate-500" />
                  <span>{t.heroCtaSecondary}</span>
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Mic className="h-3.5 w-3.5 text-emerald-600" />
                  Voice + Text AI
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-emerald-600" />
                  English &amp; Español
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Fair Housing Guardrails
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <h2 className="text-center text-xl font-bold text-slate-900 sm:text-2xl">
            {t.howItWorksTitle}
          </h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {t.steps.map((step) => (
              <div
                key={step.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <h3 className="text-base font-bold text-slate-900">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 5 Selectable Virtual Representatives */}
        <section
          id="representatives"
          className="mx-auto max-w-7xl px-4 pb-20 pt-4 sm:px-6"
        >
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {t.chooseRepTitle}
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">
              {t.chooseRepSubtitle}
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {REPRESENTATIVE_LIST.map((rep) => {
              const isLoading = creatingRep === rep.id;
              return (
                <div
                  key={rep.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${rep.accentColor} text-sm font-bold text-white shadow-sm`}
                        >
                          {rep.avatarInitials}
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-slate-900">
                            {rep.name}
                          </h3>
                          <p className="text-xs font-medium text-emerald-700">
                            {rep.role[language]}
                          </p>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="block text-lg font-extrabold text-slate-900">
                          ${rep.flatFeeUsd}
                        </span>
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          {t.perListing}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                        {rep.toneLabel[language]}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                        <Volume2 className="h-3 w-3" />
                        Voice: {rep.realtimeVoice}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                        {rep.tierLabel[language]}
                      </span>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-slate-600">
                      {rep.description[language]}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={creatingRep !== null}
                    onClick={() => handleStartWithRep(rep.id)}
                    className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:opacity-60"
                  >
                    <span>
                      {isLoading
                        ? "..."
                        : `${t.startWithRep} ${rep.name.split(" ")[0]}`}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
