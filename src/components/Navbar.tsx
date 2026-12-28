"use client";

import Link from "next/link";
import { Building2, LayoutGrid, Sparkles, UserCircle2 } from "lucide-react";
import { useEffect, useState } from "react";
import { UI_TEXT } from "@/lib/i18n";
import { Language } from "@/lib/schema";

interface NavbarProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  accountEmail?: string;
  onAccountChange?: (email: string) => void;
}

export function Navbar({
  language,
  onLanguageChange,
  accountEmail,
  onAccountChange,
}: NavbarProps) {
  const t = UI_TEXT[language];
  const [engineMode, setEngineMode] = useState<"demo" | "openai">("demo");

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data) => {
        if (data?.engineMode === "openai") {
          setEngineMode("openai");
        }
      })
      .catch(() => {});
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-800 text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-bold tracking-tight text-slate-900">
                {t.brandName}
              </span>
              <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                {t.brandTagline}
              </span>
            </div>
          </Link>

          <span
            className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold md:inline-flex ${
              engineMode === "openai"
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
            }`}
          >
            <Sparkles className="h-3 w-3" />
            {engineMode === "openai" ? t.navLiveBadge : t.navDemoBadge}
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {onAccountChange && (
            <label className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 sm:inline-flex">
              <UserCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <select
                aria-label="Demo account profile"
                value={accountEmail ?? ""}
                onChange={(e) => onAccountChange(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
              >
                <option value="">All Accounts</option>
                <option value="homeowner@estatevexa.ai">
                  homeowner@estatevexa.ai
                </option>
                <option value="investor@estatevexa.ai">
                  investor@estatevexa.ai
                </option>
              </select>
            </label>
          )}

          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <LayoutGrid className="h-4 w-4 text-emerald-600" />
            <span>{t.navDashboard}</span>
          </Link>

          <div
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold"
            role="group"
            aria-label="Language switcher"
          >
            <button
              type="button"
              onClick={() => onLanguageChange("en")}
              className={`rounded-md px-2.5 py-1 transition ${
                language === "en"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange("es")}
              className={`rounded-md px-2.5 py-1 transition ${
                language === "es"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              ES
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
