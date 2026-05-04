"use client";

import { useState, useMemo, useCallback, useRef, type DragEvent } from "react";
import {
  Rocket,
  FileText,
  X,
  Sparkles,
  AlertCircle,
  Key,
  BookOpen,
  Upload,
  Loader2,
  CheckCircle2,
  ChevronDown,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Reise } from "@/app/types/reise";
import { detectReiseart, isAufAnfrage } from "@/app/lib/utils";

/** Maximum number of trips included per catalog in the prompt to control token usage. */
const MAX_TRIPS_PER_CATALOG = 60;

const OPENAI_MODELS = [
  { value: "gpt-4o", label: "GPT-4o (empfohlen)" },
  { value: "gpt-4o-mini", label: "GPT-4o Mini (schnell & guenstig)" },
  { value: "gpt-4-turbo", label: "GPT-4 Turbo" },
];

/**
 * Placeholder used when no PDF is uploaded yet, or as fallback mock data.
 * Replace the body with the real pdf.js extraction result once integrated.
 */
const PDF_MOCK_TEXT = `[PLATZHALTER – BITTE ECHTES PDF HOCHLADEN]

GfK Reisemarkt Deutschland 2025/2026 – Konsumenten-Trend-Analyse (Auszug)

Wichtigste Erkenntnisse:
1. Nachhaltiges Reisen: 67% der deutschen Reisenden (50+) bevorzugen Busreisen als oekologische Alternative zum Fliegen.
2. Erlebnisreisen vs. Badeurlaub: Rund- und Studienreisen mit kulturellen Programmpunkten gewinnen gegenueber klassischen Badeurlauben (+12% YoY).
3. Buchungsverhalten: 78% der Senioren buchen 4–8 Monate im Voraus. Fruehbucher-Aktionen zeigen hohe Conversion-Rates.
4. Preis-Sensitivitaet: Die Zielgruppe 60+ zahlt 15–20% mehr fuer All-Inclusive und Halbpension.
5. Digitale Touchpoints: 42% recherchieren online, 71% buchen telefonisch oder im Reisebuero.
6. Top-Destinationen 2026: Kroatien, Skandinavien, Italien und Oesterreich.
7. Trend "Kleine Gruppen": Reisegruppen bis 30 Personen werden bevorzugt.
8. Saisonalitaet: Buchungspeaks Januar, Maerz–April und September.`;

type Status = "idle" | "loading" | "done" | "error";

function buildCompactSummary(reisen: Reise[]): string {
  return reisen
    .slice(0, MAX_TRIPS_PER_CATALOG)
    .map((r) => {
      const start = r.Reisetermine[0]?.start ?? "k.A.";
      const preis = isAufAnfrage(r.Preis_Basis_Euro)
        ? "Auf Anfrage"
        : `${r.Preis_Basis_Euro}€`;
      return `- ${r.Reise_Titel} | ${r.Ziellaender.join(", ")} | ab ${start} | ${r.Dauer_Tage}T | ${detectReiseart(r)} | ${preis}`;
    })
    .join("\n");
}

function buildSystemPrompt(
  katalogA: string,
  tripsA: Reise[],
  katalogB: string,
  tripsB: Reise[],
  pdfText: string
): string {
  const summaryA = buildCompactSummary(tripsA);
  const summaryB = buildCompactSummary(tripsB);
  const shownA = Math.min(tripsA.length, MAX_TRIPS_PER_CATALOG);
  const shownB = Math.min(tripsB.length, MAX_TRIPS_PER_CATALOG);

  return `Du bist der Chief Marketing Officer eines mittelstaendischen deutschen Reiseunternehmens. Deine Kernzielgruppe sind Reisende ab 55 Jahren.

## Reisekatalog A: "${katalogA}" (${tripsA.length} Reisen gesamt, ${shownA} im Prompt)
${summaryA}

## Reisekatalog B: "${katalogB}" (${tripsB.length} Reisen gesamt, ${shownB} im Prompt)
${summaryB}

## Marktdaten / Konsumentenverhalten (Quelle: hochgeladenes PDF)
${pdfText}

## Deine Aufgabe – Strategischer Marketingplan:

Erstelle einen konkreten, umsetzbaren Marketingplan. Gehe auf folgende Punkte ein:

1. **Top 5 Reisen** aus beiden Katalogen (konkrete Titel nennen), die priorisiert beworben werden sollten – mit Begruendung.
2. **Optimales Timing** fuer Kampagnen (Monate, Saisonalitaet, Buchungsvorlauf).
3. **Kanalstrategie** (Print-Katalog, Direct Mail, Social Media, Google Ads, Reisebuero-Kooperationen) – welcher Kanal fuer welche Reise und Zielgruppe?
4. **Zielgruppen-Segmente** mit konkreten Beschreibungen (z.B. "Aktive Kulturreisende 60-70", "Seniorenpaare mit hohem Reisebudget").
5. **Kampagnenideen** mit Botschaft, Format und Zeitplan.
6. **Cross-Selling-Potenzial** zwischen Katalog A und Katalog B.
7. **Risiken und Massnahmen** (z.B. Spaetbucherrabatt, Gruppengroesse).

Formatiere deine Antwort klar mit Markdown (## Ueberschriften, **Fett** fuer Highlights, - Listen).`;
}

/**
 * Parses OpenAI streaming SSE chunks robustly, handling partial lines across reads.
 */
async function streamOpenAIResponse(
  response: Response,
  onChunk: (text: string) => void
): Promise<void> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data: ")) continue;
      const data = trimmed.slice(6);
      if (data === "[DONE]") return;
      try {
        const parsed = JSON.parse(data) as {
          choices?: { delta?: { content?: string } }[];
        };
        const delta = parsed.choices?.[0]?.delta?.content ?? "";
        if (delta) onChunk(delta);
      } catch {
        // Ignore malformed JSON fragments
      }
    }
  }
}

// ---- Sub-components ----

interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder: string;
  counts?: Record<string, number>;
  icon: React.ReactNode;
}

function SelectField({ label, value, onChange, options, placeholder, counts, icon }: SelectFieldProps) {
  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-widest">
        {icon}
        {label}
      </label>
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full appearance-none px-3 py-2.5 pr-9 text-sm rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-shadow cursor-pointer"
        >
          <option value="">{placeholder}</option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}{counts ? ` (${counts[opt] ?? 0})` : ""}
            </option>
          ))}
        </select>
        <ChevronDown
          size={14}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
        />
      </div>
    </div>
  );
}

interface DropZoneProps {
  file: File | null;
  onFile: (f: File) => void;
  onClear: () => void;
}

function DropZone({ file, onFile, onClear }: DropZoneProps) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragging(false);
      const dropped = e.dataTransfer.files[0];
      if (dropped?.type === "application/pdf") onFile(dropped);
    },
    [onFile]
  );

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = () => setDragging(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (picked) onFile(picked);
  };

  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-widest">
        <Upload size={12} />
        Konsumenten-Verhalten / Trend-Analyse (PDF)
      </label>

      {file ? (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-emerald-200 bg-emerald-50">
          <FileText size={18} className="text-emerald-600 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-emerald-800 truncate">{file.name}</p>
            <p className="text-xs text-emerald-600 mt-0.5">
              {(file.size / 1024).toFixed(1)} KB &middot; PDF-Text wird simuliert
            </p>
          </div>
          <button
            onClick={onClear}
            className="shrink-0 w-7 h-7 rounded-full bg-emerald-100 hover:bg-emerald-200 text-emerald-600 flex items-center justify-center transition-colors"
            aria-label="Datei entfernen"
          >
            <X size={13} />
          </button>
        </div>
      ) : (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => inputRef.current?.click()}
          className={`relative flex flex-col items-center justify-center gap-2 px-4 py-8 rounded-xl border-2 border-dashed transition-colors cursor-pointer ${
            dragging
              ? "border-indigo-400 bg-indigo-50"
              : "border-slate-300 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50/40"
          }`}
        >
          <Upload size={22} className={dragging ? "text-indigo-500" : "text-slate-400"} />
          <p className="text-sm font-semibold text-slate-600">
            {dragging ? "Loslassen zum Hochladen" : "PDF hier ablegen"}
          </p>
          <p className="text-xs text-slate-400">oder klicken zum Auswaehlen</p>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf"
            onChange={handleInputChange}
            className="sr-only"
          />
        </div>
      )}

      <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
        <span className="font-semibold">Hinweis:</span> PDF-Parsing wird simuliert. Der eingebettete Mock-Text wird als Marktdaten-Basis genutzt. Echte PDF-Extraktion kann mit pdf.js nachgereuestet werden.
      </p>
    </div>
  );
}

// ---- Status badge ----

const STATUS_CONFIG: Record<
  Status,
  { label: string; icon: React.ReactNode; cls: string }
> = {
  idle: {
    label: "Bereit",
    icon: <Sparkles size={12} />,
    cls: "bg-slate-100 text-slate-500",
  },
  loading: {
    label: "Generiere...",
    icon: <Loader2 size={12} className="animate-spin" />,
    cls: "bg-indigo-100 text-indigo-600",
  },
  done: {
    label: "Fertig",
    icon: <CheckCircle2 size={12} />,
    cls: "bg-emerald-100 text-emerald-600",
  },
  error: {
    label: "Fehler",
    icon: <AlertCircle size={12} />,
    cls: "bg-rose-100 text-rose-600",
  },
};

// ---- Main Component ----

interface MarketingTabProps {
  reiseDaten: Reise[];
}

/**
 * Marketing tab: selects two catalogs, optionally uploads a PDF,
 * then calls OpenAI streaming API to generate a CMO-level marketing strategy.
 * Receives reiseDaten as prop to avoid a duplicate JSON fetch.
 */
export default function MarketingTab({ reiseDaten }: MarketingTabProps) {
  const ALL_KATALOGE = useMemo(
    () => [...new Set(reiseDaten.map((r) => r.Katalog).filter(Boolean))].sort(),
    [reiseDaten]
  );
  const [katalogA, setKatalogA] = useState("");
  const [katalogB, setKatalogB] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("gpt-4o");
  const [output, setOutput] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const katalogCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    reiseDaten.forEach((r) => {
      if (r.Katalog) counts[r.Katalog] = (counts[r.Katalog] ?? 0) + 1;
    });
    return counts;
  }, [reiseDaten]);

  const canSubmit =
    katalogA !== "" &&
    katalogB !== "" &&
    apiKey.trim() !== "" &&
    status !== "loading";

  const handleSubmit = useCallback(async () => {
    if (!canSubmit) return;

    setStatus("loading");
    setOutput("");
    setErrorMsg("");

    const tripsA = reiseDaten.filter((r) => r.Katalog === katalogA);
    const tripsB = reiseDaten.filter((r) => r.Katalog === katalogB);

    // Use mock text if no PDF provided; real pdf.js extraction goes here.
    const pdfText = pdfFile ? PDF_MOCK_TEXT : PDF_MOCK_TEXT;

    const systemPrompt = buildSystemPrompt(katalogA, tripsA, katalogB, tripsB, pdfText);

    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        body: JSON.stringify({
          model,
          stream: true,
          max_tokens: 3000,
          temperature: 0.7,
          messages: [{ role: "user", content: systemPrompt }],
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        let hint = "";
        if (response.status === 401) hint = "Ungültiger API-Key.";
        else if (response.status === 429) hint = "Rate-Limit erreicht – bitte kurz warten.";
        else if (response.status === 404) hint = "Modell nicht gefunden.";
        throw new Error(`HTTP ${response.status}${hint ? ` – ${hint}` : ""}: ${errBody.slice(0, 200)}`);
      }

      await streamOpenAIResponse(response, (chunk) => {
        setOutput((prev) => prev + chunk);
      });

      setStatus("done");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unbekannter Fehler";
      setErrorMsg(msg);
      setStatus("error");
    }
  }, [canSubmit, katalogA, katalogB, pdfFile, apiKey, model]);

  const statusInfo = STATUS_CONFIG[status];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      {/* ---- LEFT: Inputs ---- */}
      <div className="space-y-6">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Konfiguration</h2>
          <p className="text-sm text-slate-500 mt-1">
            Waehle zwei Kataloge, lade optional eine Trendstudie hoch und starte die KI-Analyse.
          </p>
        </div>

        {/* Catalog selects */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">
            Katalog-Vergleich
          </h3>

          <SelectField
            label="Katalog A"
            value={katalogA}
            onChange={setKatalogA}
            options={ALL_KATALOGE}
            placeholder="Katalog A auswaehlen..."
            counts={katalogCounts}
            icon={<BookOpen size={12} />}
          />

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-slate-200" />
            <span className="text-xs font-bold text-slate-400">VS</span>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          <SelectField
            label="Katalog B"
            value={katalogB}
            onChange={setKatalogB}
            options={ALL_KATALOGE}
            placeholder="Katalog B auswaehlen..."
            counts={katalogCounts}
            icon={<BookOpen size={12} />}
          />

          {katalogA && katalogB && katalogA === katalogB && (
            <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Bitte zwei verschiedene Kataloge auswaehlen.
            </p>
          )}
        </div>

        {/* PDF upload */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">
            Marktdaten
          </h3>
          <DropZone
            file={pdfFile}
            onFile={setPdfFile}
            onClear={() => setPdfFile(null)}
          />
        </div>

        {/* API Key + Model */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">
            OpenAI Konfiguration
          </h3>

          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-widest">
              <Key size={12} />
              API-Key
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-..."
              autoComplete="off"
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-shadow font-mono"
            />
            <p className="text-xs text-slate-400">
              Der Key wird nur lokal genutzt und nicht gespeichert.
            </p>
          </div>

          <SelectField
            label="Modell"
            value={model}
            onChange={setModel}
            options={OPENAI_MODELS.map((m) => m.value)}
            placeholder=""
            icon={<Sparkles size={12} />}
          />
        </div>

        {/* Submit */}
        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className={`w-full flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-2xl text-sm font-extrabold transition-all shadow-sm ${
            canSubmit
              ? "bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white shadow-indigo-200"
              : "bg-slate-100 text-slate-400 cursor-not-allowed"
          }`}
        >
          {status === "loading" ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              Strategie wird generiert...
            </>
          ) : (
            <>
              <Rocket size={16} />
              Marketing-Strategie berechnen
            </>
          )}
        </button>

        {/* Input summary */}
        {katalogA && katalogB && katalogA !== katalogB && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1 text-xs text-slate-500">
            <p>
              <span className="font-semibold text-slate-700">Katalog A:</span> {katalogA}{" "}
              <span className="text-slate-400">({katalogCounts[katalogA] ?? 0} Reisen)</span>
            </p>
            <p>
              <span className="font-semibold text-slate-700">Katalog B:</span> {katalogB}{" "}
              <span className="text-slate-400">({katalogCounts[katalogB] ?? 0} Reisen)</span>
            </p>
            <p>
              <span className="font-semibold text-slate-700">Im Prompt:</span> je max.{" "}
              {MAX_TRIPS_PER_CATALOG} Reisen pro Katalog
            </p>
          </div>
        )}
      </div>

      {/* ---- RIGHT: Output ---- */}
      <div className="flex flex-col gap-4">
        {/* Output header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">KI-Marketingplan</h2>
            <p className="text-sm text-slate-500 mt-0.5">Ergebnis des CMO-Assistenten</p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${statusInfo.cls}`}
          >
            {statusInfo.icon}
            {statusInfo.label}
          </span>
        </div>

        {/* Output box */}
        <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col min-h-[520px]">
          {/* Box header bar */}
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50 flex items-center gap-2 shrink-0">
            <Sparkles size={13} className="text-indigo-400" />
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Strategieempfehlung
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {status === "idle" && !output && (
              <div className="flex flex-col items-center justify-center h-full py-16 text-center gap-3 text-slate-300">
                <Sparkles size={40} />
                <p className="text-sm font-semibold text-slate-400">
                  Konfiguriere links und starte die Analyse
                </p>
                <p className="text-xs text-slate-300 max-w-xs">
                  Das KI-Modell erstellt einen vollstaendigen Marketingplan basierend auf deinen Katalog-Daten und den Markttrends.
                </p>
              </div>
            )}

            {status === "error" && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-start gap-3">
                <AlertCircle size={16} className="text-rose-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-rose-700">Fehler bei der API-Anfrage</p>
                  <p className="text-xs text-rose-600 mt-1 font-mono break-all">{errorMsg}</p>
                </div>
              </div>
            )}

            {output && (
              <div className="prose prose-sm prose-slate max-w-none">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{output}</ReactMarkdown>
              </div>
            )}

            {status === "loading" && !output && (
              <div className="flex items-center gap-2 text-sm text-slate-400 animate-pulse py-4">
                <Loader2 size={16} className="animate-spin" />
                Verbinde mit OpenAI...
              </div>
            )}
          </div>

          {/* Done footer */}
          {status === "done" && (
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
              <p className="text-xs text-slate-400">
                Generiert mit <span className="font-semibold">{model}</span>
              </p>
              <button
                onClick={() => {
                  setOutput("");
                  setStatus("idle");
                }}
                className="text-xs font-semibold text-slate-500 hover:text-rose-500 transition-colors"
              >
                Ergebnis loeschen
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
