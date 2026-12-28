"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  Copy,
  MessageSquare,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Navbar } from "./Navbar";
import { UI_TEXT } from "@/lib/i18n";
import { REPRESENTATIVE_LIST, REPRESENTATIVES } from "@/lib/representatives";
import {
  getFieldCompletion,
  Language,
  ListingRecord,
  RepresentativeId,
} from "@/lib/schema";

export function DashboardClient({
  initialListings,
}: {
  initialListings: ListingRecord[];
}) {
  const router = useRouter();
  const [language, setLanguage] = useState<Language>("en");
  const [accountEmail, setAccountEmail] = useState<string>("");
  const [listings, setListings] = useState<ListingRecord[]>(initialListings);
  const [selectedRep, setSelectedRep] = useState<RepresentativeId>("sofia");
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const t = UI_TEXT[language];

  useEffect(() => {
    const query = accountEmail
      ? `/api/listings?ownerEmail=${encodeURIComponent(accountEmail)}`
      : "/api/listings";
    fetch(query)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data?.listings)) {
          setListings(data.listings);
        }
      })
      .catch(() => {});
  }, [accountEmail]);

  async function handleCreateNew() {
    setCreating(true);
    try {
      const res = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language,
          representativeId: selectedRep,
          ...(accountEmail ? { ownerEmail: accountEmail } : {}),
        }),
      });
      const data = await res.json();
      if (data?.listing?.id) {
        router.push(`/workspace/${data.listing.id}`);
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/listings/${id}`, { method: "DELETE" });
    if (res.ok) {
      setListings((prev) => prev.filter((item) => item.id !== id));
    }
  }

  async function handleCopy(item: ListingRecord) {
    if (!item.generatedDescription) return;
    const text = `${item.generatedDescription.headline}\n\n${item.generatedDescription.body}\n\n${item.generatedDescription.highlights
      .map((h) => `• ${h}`)
      .join("\n")}`;
    await navigator.clipboard.writeText(text);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar
        language={language}
        onLanguageChange={setLanguage}
        accountEmail={accountEmail}
        onAccountChange={setAccountEmail}
      />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {t.dashboardTitle}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{t.dashboardSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedRep}
              onChange={(e) =>
                setSelectedRep(e.target.value as RepresentativeId)
              }
              aria-label="Choose virtual representative"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700"
            >
              {REPRESENTATIVE_LIST.map((rep) => (
                <option key={rep.id} value={rep.id}>
                  {rep.name} (${rep.flatFeeUsd})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleCreateNew}
              disabled={creating}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              <span>{creating ? "..." : t.newListingBtn.replace("+ ", "")}</span>
            </button>
          </div>
        </div>

        {listings.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <p className="text-sm text-slate-600">{t.emptyDashboard}</p>
          </div>
        ) : (
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            {listings.map((item) => {
              const rep = REPRESENTATIVES[item.representativeId];
              const completion = getFieldCompletion(item.property);
              const statusLabel =
                item.status === "published"
                  ? t.statusPublished
                  : item.status === "ready"
                  ? t.statusReady
                  : t.statusDraft;

              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            item.status === "ready" ||
                            item.status === "published"
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                              : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                          }`}
                        >
                          {statusLabel}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold uppercase text-slate-600">
                          {item.language}
                        </span>
                      </div>

                      <span className="text-xs text-slate-400">
                        {new Date(item.updatedAt).toLocaleDateString()}
                      </span>
                    </div>

                    <h2 className="mt-3 text-lg font-bold text-slate-900">
                      {item.title}
                    </h2>

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">
                        Rep: {rep.name} (${rep.flatFeeUsd})
                      </span>
                      {item.property.bedrooms !== undefined && (
                        <span>• {item.property.bedrooms} bd</span>
                      )}
                      {item.property.bathrooms !== undefined && (
                        <span>• {item.property.bathrooms} ba</span>
                      )}
                      {item.property.livingAreaSqFt !== undefined && (
                        <span>
                          • {item.property.livingAreaSqFt.toLocaleString()} sq ft
                        </span>
                      )}
                      {item.property.askingPrice !== undefined && (
                        <span className="font-semibold text-emerald-700">
                          • ${item.property.askingPrice.toLocaleString()}
                        </span>
                      )}
                    </div>

                    <div className="mt-4">
                      <div className="mb-1 flex justify-between text-xs font-medium text-slate-500">
                        <span>{t.completionLabel}</span>
                        <span>{completion.completionPercent}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all"
                          style={{ width: `${completion.completionPercent}%` }}
                        />
                      </div>
                    </div>

                    {item.generatedDescription && (
                      <p className="mt-4 line-clamp-2 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                        {item.generatedDescription.body}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                    <Link
                      href={`/workspace/${item.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-600"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>{t.resumeBtn}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>

                    <div className="flex items-center gap-2">
                      {item.generatedDescription && (
                        <button
                          type="button"
                          onClick={() => handleCopy(item)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {copiedId === item.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span>{t.copiedToast}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>{t.copyBtn}</span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.deleteBtn}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
