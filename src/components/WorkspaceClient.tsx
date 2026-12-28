"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FileText,
  MessageSquare,
  Mic,
  MicOff,
  Radio,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Navbar } from "./Navbar";
import { FIELD_LABELS, UI_TEXT } from "@/lib/i18n";
import { REPRESENTATIVE_LIST, REPRESENTATIVES } from "@/lib/representatives";
import {
  buildResoMlsPayload,
  getFieldCompletion,
  Language,
  ListingRecord,
  ListingStatus,
  PropertyData,
  PropertyFieldKey,
  PropertyPatch,
  PropertyType,
  RepresentativeId,
} from "@/lib/schema";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

function getContextualVoiceSample(
  property: PropertyData,
  language: Language
): string {
  const completion = getFieldCompletion(property);
  const next = completion.missingRequired[0] ?? completion.missingOptional[0];
  if (language === "es") {
    switch (next) {
      case "location":
        return "La casa está en 742 Ocean Drive, Miami, Florida";
      case "propertyType":
        return "Es una casa unifamiliar";
      case "bedrooms":
        return "Tiene 3 habitaciones";
      case "bathrooms":
        return "Tiene 2.5 baños";
      case "livingAreaSqFt":
        return "Tiene 2,150 pies cuadrados";
      case "askingPrice":
        return "El precio solicitado es $545,000";
      case "yearBuilt":
        return "Fue construida en 2019";
      case "garageSpaces":
        return "Tiene garaje para 2 autos";
      default:
        return "Tiene piscina y cocina remodelada";
    }
  }
  switch (next) {
    case "location":
      return "The home is at 742 Ocean Drive, Miami, FL";
    case "propertyType":
      return "It is a single family home";
    case "bedrooms":
      return "It has 3 bedrooms";
    case "bathrooms":
      return "It has 2.5 bathrooms";
    case "livingAreaSqFt":
      return "Approximately 2,150 square feet";
    case "askingPrice":
      return "Asking price is $545,000";
    case "yearBuilt":
      return "Built in 2019";
    case "garageSpaces":
      return "2-car garage";
    default:
      return "It has a swimming pool and renovated kitchen";
  }
}

export function WorkspaceClient({
  initialListing,
}: {
  initialListing: ListingRecord;
}) {
  const [listing, setListing] = useState<ListingRecord>(initialListing);
  const [amenitiesInput, setAmenitiesInput] = useState<string>(
    initialListing.property.amenities.join(", ")
  );
  const [inputMode, setInputMode] = useState<"text" | "voice">("text");
  const [mobileTab, setMobileTab] = useState<"chat" | "property">("chat");
  const [draftText, setDraftText] = useState("");
  const [sending, setSending] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [copiedJsonFlag, setCopiedJsonFlag] = useState(false);
  const [showMlsJson, setShowMlsJson] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Voice & WebRTC states
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [rtcConnected, setRtcConnected] = useState(false);
  const [voiceSession, setVoiceSession] = useState<{
    lang: string;
    rate: number;
    pitch: number;
    mode: string;
    clientSecret?: string;
    model?: string;
  }>({
    lang: initialListing.language === "es" ? "es-ES" : "en-US",
    rate: REPRESENTATIVES[initialListing.representativeId].speechRate,
    pitch: REPRESENTATIVES[initialListing.representativeId].speechPitch,
    mode: "demo",
  });

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const language = listing.language;
  const t = UI_TEXT[language];
  const rep = REPRESENTATIVES[listing.representativeId];
  const completion = useMemo(
    () => getFieldCompletion(listing.property),
    [listing.property]
  );
  const mlsPayload = useMemo(
    () => buildResoMlsPayload(listing, rep.flatFeeUsd),
    [listing, rep.flatFeeUsd]
  );
  const nextVoiceSample = useMemo(
    () => getContextualVoiceSample(listing.property, language),
    [listing.property, language]
  );

  useEffect(() => {
    const win = window as SpeechWindow;
    setVoiceSupported(
      Boolean(win.SpeechRecognition || win.webkitSpeechRecognition)
    );
    return () => {
      disconnectWebRTC();
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [listing.messages.length]);

  useEffect(() => {
    fetch("/api/realtime/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        representativeId: listing.representativeId,
        language: listing.language,
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data?.voiceConfig) {
          setVoiceSession({
            lang: data.voiceConfig.lang,
            rate: data.voiceConfig.rate,
            pitch: data.voiceConfig.pitch,
            mode: data.mode || "demo",
            clientSecret: data?.session?.client_secret?.value,
            model: data?.session?.model,
          });
        }
      })
      .catch(() => {});
  }, [listing.representativeId, listing.language]);

  function speakText(text: string) {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      !autoSpeak
    ) {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voiceSession.lang;
    utterance.rate = voiceSession.rate;
    utterance.pitch = voiceSession.pitch;
    window.speechSynthesis.speak(utterance);
  }

  async function sendMessageToAI(
    messageText: string,
    mode: "text" | "voice"
  ) {
    const trimmed = messageText.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setErrorBanner(null);
    if (mode === "text") setDraftText("");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId: listing.id,
          message: trimmed,
          mode,
          language: listing.language,
          representativeId: listing.representativeId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data?.error || "Failed to send message");
        return;
      }
      if (data?.listing) {
        setListing(data.listing);
        setAmenitiesInput(data.listing.property.amenities.join(", "));
        if (mode === "voice" && data?.reply) {
          speakText(data.reply);
        }
      }
    } catch {
      setErrorBanner("Network error while contacting AI assistant.");
    } finally {
      setSending(false);
    }
  }

  async function connectWebRTC() {
    if (!voiceSession.clientSecret || rtcConnected) return;
    try {
      setErrorBanner(null);
      const pc = new RTCPeerConnection();
      peerRef.current = pc;

      pc.ontrack = (event) => {
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = event.streams[0];
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const dc = pc.createDataChannel("oai-events");
      dc.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type?: string;
            transcript?: string;
          };
          if (
            msg.type ===
              "conversation.item.input_audio_transcription.completed" &&
            msg.transcript
          ) {
            void sendMessageToAI(msg.transcript, "voice");
          }
        } catch {
          // Ignore non-JSON control events
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const model = voiceSession.model || "gpt-4o-realtime-preview";
      const sdpRes = await fetch(
        `https://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`,
        {
          method: "POST",
          body: offer.sdp,
          headers: {
            Authorization: `Bearer ${voiceSession.clientSecret}`,
            "Content-Type": "application/sdp",
          },
        }
      );

      if (!sdpRes.ok) {
        throw new Error("Realtime WebRTC handshake failed");
      }

      const answerSdp = await sdpRes.text();
      await pc.setRemoteDescription({ type: "answer", sdp: answerSdp });
      setRtcConnected(true);
    } catch {
      disconnectWebRTC();
      setErrorBanner(
        "Could not connect OpenAI Realtime WebRTC stream. Falling back to Demo Voice."
      );
    }
  }

  function disconnectWebRTC() {
    peerRef.current?.close();
    peerRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    setRtcConnected(false);
  }

  function startListening() {
    const win = window as SpeechWindow;
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    const recognition = new SpeechRec();
    recognition.lang = voiceSession.lang;
    recognition.interimResults = true;
    recognition.continuous = false;

    let finalTranscript = "";

    recognition.onresult = (event) => {
      let interim = "";
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalTranscript += `${res[0].transcript} `;
        } else {
          interim += res[0].transcript;
        }
      }
      setInterimTranscript(interim || finalTranscript);
    };

    recognition.onerror = () => {
      setIsListening(false);
      setInterimTranscript("");
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript("");
      const spoken = finalTranscript.trim();
      if (spoken) {
        void sendMessageToAI(spoken, "voice");
      }
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  }

  function stopListening() {
    recognitionRef.current?.stop();
    setIsListening(false);
  }

  function buildFullPropertyPatch(
    prop: PropertyData,
    rawAmenities: string
  ): PropertyPatch {
    const parsedAmenities = rawAmenities
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    return {
      address: prop.address ?? null,
      city: prop.city ?? null,
      state: prop.state ?? null,
      propertyType: prop.propertyType ?? null,
      bedrooms: prop.bedrooms ?? null,
      bathrooms: prop.bathrooms ?? null,
      livingAreaSqFt: prop.livingAreaSqFt ?? null,
      askingPrice: prop.askingPrice ?? null,
      yearBuilt: prop.yearBuilt ?? null,
      garageSpaces: prop.garageSpaces ?? null,
      sellerNotes: prop.sellerNotes || null,
      amenities: parsedAmenities,
    };
  }

  async function patchListing(payload: {
    language?: Language;
    representativeId?: RepresentativeId;
    status?: ListingStatus;
    property?: PropertyPatch;
    generatedDescription?: ListingRecord["generatedDescription"];
  }) {
    setSaving(true);
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/listings/${listing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data?.listing) {
        setListing(data.listing);
        setAmenitiesInput(data.listing.property.amenities.join(", "));
        setSavedFlag(true);
        setTimeout(() => setSavedFlag(false), 1600);
      } else if (!res.ok) {
        setErrorBanner(data?.error || "Could not save changes");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateListing() {
    setGenerating(true);
    setErrorBanner(null);
    try {
      // Persist any pending inline edits before generating
      await patchListing({
        property: buildFullPropertyPatch(listing.property, amenitiesInput),
      });

      const res = await fetch("/api/generate-listing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId: listing.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(
          data?.error || "Complete required fields before generating."
        );
        return;
      }
      if (data?.listing) {
        setListing(data.listing);
      }
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopyListing() {
    if (!listing.generatedDescription) return;
    const text = `${listing.generatedDescription.headline}\n\n${listing.generatedDescription.body}\n\n${listing.generatedDescription.highlights
      .map((h) => `• ${h}`)
      .join("\n")}`;
    await navigator.clipboard.writeText(text);
    setCopiedFlag(true);
    setTimeout(() => setCopiedFlag(false), 1800);
  }

  async function handleCopyMlsJson() {
    await navigator.clipboard.writeText(JSON.stringify(mlsPayload, null, 2));
    setCopiedJsonFlag(true);
    setTimeout(() => setCopiedJsonFlag(false), 1800);
  }

  function updateLocalPropertyField<K extends keyof PropertyData>(
    key: K,
    value: PropertyData[K]
  ) {
    setListing((prev) => {
      const nextProp = { ...prev.property, [key]: value };
      if (key === "address" && !value) {
        delete nextProp.address;
        delete nextProp.city;
        delete nextProp.state;
      }
      return {
        ...prev,
        property: nextProp,
      };
    });
  }

  const requiredKeys: PropertyFieldKey[] = [
    "location",
    "propertyType",
    "bedrooms",
    "bathrooms",
    "livingAreaSqFt",
    "askingPrice",
  ];
  const optionalKeys: PropertyFieldKey[] = [
    "yearBuilt",
    "garageSpaces",
    "amenities",
  ];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <audio ref={remoteAudioRef} autoPlay className="hidden" />
      <Navbar
        language={language}
        onLanguageChange={(nextLang) => {
          setListing((prev) => ({ ...prev, language: nextLang }));
          void patchListing({ language: nextLang });
        }}
      />

      {/* Workspace Top Bar */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t.workspaceBack}</span>
            </Link>
            <div>
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">
                {listing.title}
              </h1>
              <p className="text-[11px] text-slate-500">
                {t.completionLabel}: {completion.completionPercent}% •{" "}
                {rep.name} (${rep.flatFeeUsd}) •{" "}
                <span className="uppercase font-semibold">{listing.status}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Switch virtual representative"
              value={listing.representativeId}
              onChange={(e) => {
                const nextRep = e.target.value as RepresentativeId;
                void patchListing({ representativeId: nextRep });
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
            >
              {REPRESENTATIVE_LIST.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} — ${r.flatFeeUsd}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                patchListing({
                  property: buildFullPropertyPatch(
                    listing.property,
                    amenitiesInput
                  ),
                })
              }
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-600 disabled:opacity-60"
            >
              {savedFlag ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                  <span>{t.savedToast}</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  <span>{t.saveChangesBtn}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Tab Switcher */}
        <div className="flex border-t border-slate-100 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileTab("chat")}
            className={`flex-1 py-2.5 text-xs font-bold ${
              mobileTab === "chat"
                ? "border-b-2 border-emerald-600 text-emerald-700"
                : "text-slate-500"
            }`}
          >
            {t.modeText} / {t.modeVoice}
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("property")}
            className={`flex-1 py-2.5 text-xs font-bold ${
              mobileTab === "property"
                ? "border-b-2 border-emerald-600 text-emerald-700"
                : "text-slate-500"
            }`}
          >
            {t.propertyPanelTitle} ({completion.completionPercent}%)
          </button>
        </div>
      </div>

      {errorBanner && (
        <div className="mx-auto mt-3 w-full max-w-7xl px-4 sm:px-6">
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
            {errorBanner}
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-5 sm:px-6 lg:grid-cols-12">
        {/* Left: AI Conversation (Text + Voice) */}
        <section
          className={`flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-6 ${
            mobileTab === "chat" ? "flex" : "hidden lg:flex"
          }`}
          style={{ minHeight: "640px", maxHeight: "82vh" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${rep.accentColor} text-xs font-bold text-white`}
              >
                {rep.avatarInitials}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-slate-900">
                    {rep.name}
                  </span>
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                </div>
                <span className="block text-[11px] text-slate-500">
                  {rep.toneLabel[language]} • Voice: {rep.realtimeVoice}
                </span>
              </div>
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setInputMode("text")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                  inputMode === "text"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>{t.modeText}</span>
              </button>
              <button
                type="button"
                onClick={() => setInputMode("voice")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                  inputMode === "voice"
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Mic className="h-3.5 w-3.5" />
                <span>{t.modeVoice}</span>
              </button>
            </div>
          </div>

          <div className="border-b border-slate-100 bg-emerald-50/50 px-4 py-1.5 text-[11px] font-medium text-emerald-800">
            {t.architectureNote}
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {listing.messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isUser ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? "bg-slate-900 text-white"
                        : "border border-slate-200 bg-slate-50 text-slate-800"
                    }`}
                  >
                    <p>{msg.content}</p>

                    {msg.extractedSummary && msg.extractedSummary.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {msg.extractedSummary.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800"
                          >
                            + {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="mt-1 text-[10px] uppercase tracking-wide text-slate-400">
                    {msg.mode === "voice" ? "Voice" : "Text"}
                  </span>
                </div>
              );
            })}

            {sending && (
              <div className="flex items-start">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-500">
                  {rep.name} ...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Input Area: Text or Voice */}
          {inputMode === "text" ? (
            <div className="border-t border-slate-200 bg-white p-3">
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-400">
                  {t.quickSamplesLabel}
                </span>
                {t.quickSamples.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => void sendMessageToAI(sample, "text")}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessageToAI(draftText, "text");
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={t.inputPlaceholder}
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !draftText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">{t.sendBtn}</span>
                </button>
              </form>
            </div>
          ) : (
            <div className="border-t border-slate-200 bg-slate-900 p-4 text-white">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-emerald-300">
                  {voiceSession.mode === "openai-realtime"
                    ? "OpenAI Realtime WebRTC Ready"
                    : "Demo Voice Engine (Web Speech API)"}
                </span>

                <button
                  type="button"
                  onClick={() => setAutoSpeak((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                >
                  {autoSpeak ? (
                    <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span>{t.voiceAutoSpeak}</span>
                </button>
              </div>

              <div className="mt-4 flex flex-col items-center justify-center gap-3">
                {(isListening || rtcConnected) && (
                  <div className="flex h-8 items-center gap-1">
                    {[0, 1, 2, 3, 4, 5].map((bar) => (
                      <span
                        key={bar}
                        className="voice-bar h-7 w-1.5 rounded-full bg-emerald-400"
                        style={{ animationDelay: `${bar * 0.12}s` }}
                      />
                    ))}
                  </div>
                )}

                {interimTranscript && (
                  <p className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs italic text-slate-200">
                    &ldquo;{interimTranscript}&rdquo;
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {voiceSession.mode === "openai-realtime" &&
                    voiceSession.clientSecret && (
                      <button
                        type="button"
                        onClick={
                          rtcConnected ? disconnectWebRTC : connectWebRTC
                        }
                        className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold shadow-md transition ${
                          rtcConnected
                            ? "bg-rose-600 text-white hover:bg-rose-700"
                            : "bg-sky-500 text-slate-950 hover:bg-sky-400"
                        }`}
                      >
                        <Radio className="h-4 w-4" />
                        <span>
                          {rtcConnected
                            ? "Disconnect WebRTC"
                            : "Connect OpenAI WebRTC"}
                        </span>
                      </button>
                    )}

                  {voiceSupported ? (
                    <button
                      type="button"
                      onClick={isListening ? stopListening : startListening}
                      disabled={sending}
                      className={`inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold shadow-md transition ${
                        isListening
                          ? "bg-rose-600 text-white hover:bg-rose-700"
                          : "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                      }`}
                    >
                      {isListening ? (
                        <>
                          <MicOff className="h-4 w-4" />
                          <span>{t.voiceStop}</span>
                        </>
                      ) : (
                        <>
                          <Mic className="h-4 w-4" />
                          <span>{t.voiceStart}</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <p className="text-center text-xs text-amber-300">
                      {t.voiceNotSupported}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void sendMessageToAI(nextVoiceSample, "voice")}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  {t.voiceSimulateBtn}: &ldquo;{nextVoiceSample}&rdquo;
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right: Live Property Card + Listing Preview + Usage/MLS */}
        <section
          className={`space-y-5 lg:col-span-6 ${
            mobileTab === "property" ? "block" : "hidden lg:block"
          }`}
        >
          {/* Structured Property Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {t.propertyPanelTitle}
              </h2>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                {completion.completedRequiredCount}/
                {completion.totalRequiredCount} Required •{" "}
                {completion.completionPercent}%
              </span>
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${completion.completionPercent}%` }}
              />
            </div>

            {/* Required vs Optional Field Status Pills */}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {requiredKeys.map((key) => {
                const isMissing = completion.missingRequired.includes(key);
                return (
                  <span
                    key={key}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      isMissing
                        ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                        : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {FIELD_LABELS[key][language]}
                  </span>
                );
              })}
              {optionalKeys.map((key) => {
                const isMissing = completion.missingOptional.includes(key);
                return (
                  <span
                    key={key}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      isMissing
                        ? "bg-slate-100 text-slate-500"
                        : "bg-sky-50 text-sky-700 ring-1 ring-sky-200"
                    }`}
                  >
                    {FIELD_LABELS[key][language]}
                  </span>
                );
              })}
            </div>

            <p className="mt-4 text-[11px] text-slate-500">
              {t.editInlineHint}
            </p>

            {/* Inline Editable Grid */}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
                {FIELD_LABELS.location[language]}
                <input
                  type="text"
                  value={
                    listing.property.address ||
                    [listing.property.city, listing.property.state]
                      .filter(Boolean)
                      .join(", ")
                  }
                  onChange={(e) =>
                    updateLocalPropertyField(
                      "address",
                      e.target.value || undefined
                    )
                  }
                  placeholder="742 Ocean Dr, Miami, FL"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-normal text-slate-900"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                {FIELD_LABELS.propertyType[language]}
                <select
                  value={listing.property.propertyType || ""}
                  onChange={(e) =>
                    updateLocalPropertyField(
                      "propertyType",
                      (e.target.value || undefined) as PropertyType | undefined
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-normal text-slate-900"
                >
                  <option value="">--</option>
                  <option value="Single Family Home">Single Family Home</option>
                  <option value="Condo">Condo</option>
                  <option value="Townhouse">Townhouse</option>
                  <option value="Multi-Family">Multi-Family</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                {FIELD_LABELS.askingPrice[language]} ($)
                <input
                  type="number"
                  value={listing.property.askingPrice ?? ""}
                  onChange={(e) =>
                    updateLocalPropertyField(
                      "askingPrice",
                      e.target.value !== "" ? Number(e.target.value) : undefined
                    )
                  }
                  placeholder="545000"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-normal text-slate-900"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                {FIELD_LABELS.bedrooms[language]}
                <input
                  type="number"
                  value={listing.property.bedrooms ?? ""}
                  onChange={(e) =>
                    updateLocalPropertyField(
                      "bedrooms",
                      e.target.value !== "" ? Number(e.target.value) : undefined
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-normal text-slate-900"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                {FIELD_LABELS.bathrooms[language]}
                <input
                  type="number"
                  step="0.5"
                  value={listing.property.bathrooms ?? ""}
                  onChange={(e) =>
                    updateLocalPropertyField(
                      "bathrooms",
                      e.target.value !== "" ? Number(e.target.value) : undefined
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-normal text-slate-900"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                {FIELD_LABELS.livingAreaSqFt[language]}
                <input
                  type="number"
                  value={listing.property.livingAreaSqFt ?? ""}
                  onChange={(e) =>
                    updateLocalPropertyField(
                      "livingAreaSqFt",
                      e.target.value !== "" ? Number(e.target.value) : undefined
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-normal text-slate-900"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                {FIELD_LABELS.yearBuilt[language]}
                <input
                  type="number"
                  value={listing.property.yearBuilt ?? ""}
                  onChange={(e) =>
                    updateLocalPropertyField(
                      "yearBuilt",
                      e.target.value !== "" ? Number(e.target.value) : undefined
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-normal text-slate-900"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                {FIELD_LABELS.garageSpaces[language]}
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={listing.property.garageSpaces ?? ""}
                  onChange={(e) =>
                    updateLocalPropertyField(
                      "garageSpaces",
                      e.target.value !== "" ? Number(e.target.value) : undefined
                    )
                  }
                  placeholder="2"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-normal text-slate-900"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                {FIELD_LABELS.amenities[language]}
                <input
                  type="text"
                  value={amenitiesInput}
                  onChange={(e) => setAmenitiesInput(e.target.value)}
                  onBlur={() =>
                    updateLocalPropertyField(
                      "amenities",
                      amenitiesInput
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean)
                    )
                  }
                  placeholder="Swimming Pool, Renovated Kitchen"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-normal text-slate-900"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
                {FIELD_LABELS.sellerNotes[language]}
                <input
                  type="text"
                  value={listing.property.sellerNotes ?? ""}
                  onChange={(e) =>
                    updateLocalPropertyField(
                      "sellerNotes",
                      e.target.value || undefined
                    )
                  }
                  placeholder="New roof installed in 2024, quiet cul-de-sac"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-normal text-slate-900"
                />
              </label>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!completion.isReadyForGeneration || generating}
                onClick={handleGenerateListing}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {generating
                    ? t.generating
                    : listing.generatedDescription
                    ? t.regenerateBtn
                    : t.generateBtn}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowMlsJson((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Code2 className="h-4 w-4 text-slate-500" />
                <span>{t.mlsExportBtn}</span>
              </button>
            </div>
          </div>

          {/* Listing Description Preview & Editor */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-emerald-600" />
                <h2 className="text-base font-bold text-slate-900">
                  {t.listingPreviewTitle}
                </h2>
              </div>

              {listing.generatedDescription && (
                <button
                  type="button"
                  onClick={handleCopyListing}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {copiedFlag ? (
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
            </div>

            {!listing.generatedDescription ? (
              <p className="mt-4 rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-slate-500">
                {t.noDescriptionYet}
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{listing.generatedDescription.complianceNote}</span>
                </div>

                <input
                  type="text"
                  value={listing.generatedDescription.headline}
                  onChange={(e) =>
                    setListing((prev) =>
                      prev.generatedDescription
                        ? {
                            ...prev,
                            generatedDescription: {
                              ...prev.generatedDescription,
                              headline: e.target.value,
                            },
                          }
                        : prev
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-900"
                />

                <textarea
                  rows={5}
                  value={listing.generatedDescription.body}
                  onChange={(e) =>
                    setListing((prev) =>
                      prev.generatedDescription
                        ? {
                            ...prev,
                            generatedDescription: {
                              ...prev.generatedDescription,
                              body: e.target.value,
                            },
                          }
                        : prev
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm leading-relaxed text-slate-700"
                />

                <div className="flex flex-wrap gap-1.5">
                  {listing.generatedDescription.highlights.map((item) => (
                    <span
                      key={item}
                      className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                    >
                      {item}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      patchListing({
                        generatedDescription: listing.generatedDescription,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{t.saveChangesBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => patchListing({ status: "published" })}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{t.markPublishedBtn}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Usage & Pricing + Optional MLS RESO JSON Preview */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800">{t.usageTitle}</span>
              <span className="font-semibold text-emerald-700">
                {rep.name}: ${rep.flatFeeUsd} {t.perListing}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-600">
              <span>Text Turns: {listing.usageStats?.textTurns ?? 0}</span>
              <span>Voice Turns: {listing.usageStats?.voiceTurns ?? 0}</span>
              <span>
                Est. Tokens: {listing.usageStats?.estimatedTokens ?? 0}
              </span>
            </div>

            {showMlsJson && (
              <div className="mt-3 border-t border-slate-100 pt-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    {t.mlsExportTitle}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyMlsJson}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    {copiedJsonFlag ? t.copiedToast : "Copy JSON"}
                  </button>
                </div>
                <pre className="max-h-56 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] text-emerald-300">
                  {JSON.stringify(mlsPayload, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
