"use server";

import fs from "fs/promises";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import type { Reise } from "@/app/types/reise";
import { parseGermanDate } from "@/app/lib/utils";

// ---- Public types (shared with client component) ----

export type TimeframeMode = "next-month" | "specific-month" | "specific-quarter";

/**
 * Serialisable time-window descriptor sent from the client to the server action.
 * `year` and `month`/`quarter` are only required for the two "specific" modes.
 */
export interface Timeframe {
  mode: TimeframeMode;
  /** Calendar year – required for specific-month and specific-quarter. */
  year?: number;
  /** 1–12 – required for specific-month. */
  month?: number;
  /** 1–4 – required for specific-quarter. */
  quarter?: number;
}

export type TrendScore = "high" | "medium" | "low";

export interface TripWithTrend {
  title: string;
  countries: string[];
  startDate: string;
  endDate: string;
  durationDays: number;
  price: number | null;
  keyword: string;
  searchVolume: number;
  trendScore: TrendScore;
  catalog: string;
}

export interface ForecastResult {
  report: string;
  trips: TripWithTrend[];
  periodLabel: string;
  totalFound: number;
  /** Ordered list of selected catalog names – used by the client for badge colouring. */
  catalogs: string[];
}

// ---- Timeframe date-range helpers ----

const QUARTER_MONTH_LABELS: [string, string][] = [
  ["Jan", "Mrz"],
  ["Apr", "Jun"],
  ["Jul", "Sep"],
  ["Okt", "Dez"],
];

/**
 * Converts a Timeframe descriptor into a concrete [start, end] date pair and a
 * human-readable German label. All dates are at midnight local time.
 */
function resolveTimeframe(tf: Timeframe): { start: Date; end: Date; label: string } {
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  if (tf.mode === "next-month") {
    const start = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 2, 0);
    const label = start.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
    return { start, end, label: `Nächster Monat (${label})` };
  }

  if (tf.mode === "specific-month") {
    const year = tf.year ?? now.getFullYear();
    const month = tf.month ?? now.getMonth() + 2;
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0);
    const label = start.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
    return { start, end, label };
  }

  // specific-quarter
  const year = tf.year ?? now.getFullYear();
  const quarter = tf.quarter ?? Math.floor(now.getMonth() / 3) + 2;
  const startMonthIdx = (quarter - 1) * 3;
  const start = new Date(year, startMonthIdx, 1);
  const end = new Date(year, startMonthIdx + 3, 0);
  const [m1, m2] = QUARTER_MONTH_LABELS[quarter - 1];
  return { start, end, label: `Q${quarter} ${year} (${m1}–${m2})` };
}

// ---- Catalog filtering ----

/**
 * Returns only trips that belong to one of the selected catalogs.
 * When the catalog list is empty the full input is returned unchanged.
 */
function filterByCatalogs(reisen: Reise[], catalogs: string[]): Reise[] {
  if (catalogs.length === 0) return reisen;
  const catalogSet = new Set(catalogs);
  return reisen.filter((r) => catalogSet.has(r.Katalog ?? ""));
}

// ---- Date-based trip filtering ----

/**
 * Returns trips whose first start date within the resolved time window.
 * Each trip appears at most once, paired with its matching termin index.
 */
function filterTripsByTimeframe(
  reisen: Reise[],
  tf: Timeframe
): { reise: Reise; startDate: Date; terminIndex: number }[] {
  const { start, end } = resolveTimeframe(tf);
  const results: { reise: Reise; startDate: Date; terminIndex: number }[] = [];

  for (const reise of reisen) {
    for (let i = 0; i < reise.Reisetermine.length; i++) {
      const parsed = parseGermanDate(reise.Reisetermine[i].start);
      if (!parsed) continue;
      if (parsed >= start && parsed <= end) {
        results.push({ reise, startDate: parsed, terminIndex: i });
        break;
      }
    }
  }

  return results;
}

// ---- Keyword helpers ----

/**
 * Builds a representative German SEO keyword from trip title and primary country.
 * Used both for the Sistrix query string and as display label in the UI.
 */
function buildKeyword(title: string, countries: string[]): string {
  const country = (countries[0] ?? "").toLowerCase();
  const words = title.split(/\s+/).slice(0, 4).join(" ");
  return `${words} ${country} reise`.trim();
}

function classifyTrendScore(volume: number): TrendScore {
  if (volume >= 5000) return "high";
  if (volume >= 2000) return "medium";
  return "low";
}

// ---- Mock fallback (used when SISTRIX_API_KEY is not set) ----

/**
 * Deterministic pseudo-random volume derived from the trip title.
 * Ensures reproducible demo results without live API access.
 *
 * @returns Monthly search volume in the range 300–8 500.
 */
function mockSearchVolume(title: string): number {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = ((hash * 31) + title.charCodeAt(i)) & 0x7fffffff;
  }
  return 300 + (hash % 8200);
}

// ---- Sistrix API integration ----

/** Relevant fields from a single Sistrix kwdata entry. */
interface SistrixKwEntry {
  kw?: string;
  country?: string;
  searchvolume?: number;
  globalvolume?: number;
  volume?: number;
  num?: number;
}

interface SistrixAnswerBlock {
  kwdata?: SistrixKwEntry[];
  error?: { code: string; message: string }[];
}

interface SistrixApiResponse {
  answer?: SistrixAnswerBlock[];
}

/**
 * Number of concurrent Sistrix requests per batch.
 * Keep low to stay within typical API rate limits.
 */
const SISTRIX_BATCH_SIZE = 3;

/**
 * Extracts the monthly search volume from a Sistrix API response.
 * Tries multiple known field names to be resilient against API version changes.
 *
 * @returns Search volume or 0 when the response contains no volume data.
 */
function extractSistrixVolume(data: SistrixApiResponse): number {
  const block = data.answer?.[0];
  if (!block) return 0;

  // Surface API-level errors early without exposing message content in logs.
  if (block.error && block.error.length > 0) {
    console.warn(
      "Sistrix API returned an error block (code %s).",
      block.error[0]?.code ?? "unknown"
    );
    return 0;
  }

  const entries = block.kwdata;
  if (!entries || entries.length === 0) return 0;

  const entry = entries[0];
  return (
    entry.searchvolume ??
    entry.globalvolume ??
    entry.volume ??
    entry.num ??
    0
  );
}

/**
 * Strips a secret value from a string before it is written to any log output.
 * Prevents API keys from leaking into terminals, Vercel log streams or
 * third-party log forwarders when Node.js includes the full request URL in a
 * fetch error message.
 *
 * @param text   - Raw string that may contain the secret.
 * @param secret - Value to redact (e.g. the API key).
 */
function redactSecret(text: string, secret: string): string {
  if (!secret) return text;
  return text.split(secret).join("[REDACTED]");
}

/**
 * Fetches the monthly German search volume for a single keyword from Sistrix.
 *
 * Endpoint: GET https://api.sistrix.com/keyword.seo
 * Params:   api_key, kw, country=de, format=json
 *
 * Returns 0 on any error (HTTP error, network failure, parse error, not found)
 * so that the caller can continue processing the remaining keywords.
 *
 * @param keyword - The keyword to look up.
 * @param apiKey  - Sistrix API key. Redacted from all log output via redactSecret().
 */
async function fetchSistrixVolume(keyword: string, apiKey: string): Promise<number> {
  const url = new URL("https://api.sistrix.com/keyword.seo");
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("kw", keyword);
  url.searchParams.set("country", "de");
  url.searchParams.set("format", "json");

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
  } catch (err: unknown) {
    // Node.js can embed the full request URL (including api_key) in network
    // error messages. Always redact before logging.
    const raw = err instanceof Error ? err.message : String(err);
    console.error(
      "Sistrix API Error (network) for keyword '%s': %s",
      keyword,
      redactSecret(raw, apiKey)
    );
    return 0;
  }

  if (response.status === 429) {
    console.error(
      "Sistrix API Error: rate limit reached (keyword: '%s'). Returning 0.",
      keyword
    );
    return 0;
  }

  if (!response.ok) {
    console.error(
      "Sistrix API Error: HTTP %d for keyword '%s'. Returning 0.",
      response.status,
      keyword
    );
    return 0;
  }

  let data: SistrixApiResponse;
  try {
    data = (await response.json()) as SistrixApiResponse;
  } catch (err: unknown) {
    const raw = err instanceof Error ? err.message : String(err);
    console.error(
      "Sistrix API Error (JSON parse) for keyword '%s': %s",
      keyword,
      redactSecret(raw, apiKey)
    );
    return 0;
  }

  return extractSistrixVolume(data);
}

/**
 * Processes an array of items concurrently in fixed-size batches.
 * Each item is processed independently; a failing item does not abort the batch.
 */
async function processBatch<T, R>(
  items: T[],
  fn: (item: T) => Promise<R>,
  batchSize: number
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const batchResults = await Promise.all(batch.map(fn));
    results.push(...batchResults);
  }
  return results;
}

/**
 * Fetches keyword search volumes for each filtered trip.
 *
 * - When SISTRIX_API_KEY is set: calls the Sistrix API in batches of
 *   {@link SISTRIX_BATCH_SIZE}. Individual lookup failures silently fall back
 *   to 0 so the remaining trips are unaffected.
 * - When SISTRIX_API_KEY is not set: returns deterministic mock volumes so the
 *   UI remains fully functional without live API credentials.
 *
 * NOTE: Each trip produces one Sistrix API credit. For large result sets
 * (>50 trips) consider adding a per-batch delay or restricting the input size.
 */
async function fetchKeywordVolumes(
  filtered: { reise: Reise; startDate: Date; terminIndex: number }[]
): Promise<TripWithTrend[]> {
  const apiKey = process.env.SISTRIX_API_KEY?.trim();

  // Build the base trip objects (no volume yet) to avoid duplication.
  const bases = filtered.map(({ reise, terminIndex }) => {
    const termin = reise.Reisetermine[terminIndex];
    return {
      title: reise.Reise_Titel,
      countries: reise.Ziellaender,
      startDate: termin.start,
      endDate: termin.ende,
      durationDays: reise.Dauer_Tage,
      price: reise.Preis_Basis_Euro,
      keyword: buildKeyword(reise.Reise_Titel, reise.Ziellaender),
      catalog: reise.Katalog ?? "",
    };
  });

  // ---- No API key: use mock volumes ----
  if (!apiKey) {
    return bases.map((base) => {
      const vol = mockSearchVolume(base.title);
      return { ...base, searchVolume: vol, trendScore: classifyTrendScore(vol) };
    });
  }

  // ---- Real Sistrix API calls ----
  const volumes = await processBatch(
    bases,
    async (base) => {
      try {
        return await fetchSistrixVolume(base.keyword, apiKey);
      } catch (err: unknown) {
        // Defensive outer catch – fetchSistrixVolume already handles its own
        // errors, but this ensures processBatch never rejects.
        console.warn(
          "Unexpected error fetching volume for '%s': %s",
          base.keyword,
          err instanceof Error ? err.constructor.name : typeof err
        );
        return 0;
      }
    },
    SISTRIX_BATCH_SIZE
  );

  return bases.map((base, i) => {
    const vol = volumes[i] ?? 0;
    return { ...base, searchVolume: vol, trendScore: classifyTrendScore(vol) };
  });
}

// ---- Gemini report generation ----

const MAX_TRIPS_PER_CATALOG_IN_PROMPT = 12;

/**
 * Builds a catalog-aware Gemini prompt.
 * When two catalogs are selected the prompt explicitly requests a comparison.
 */
function buildGeminiPrompt(
  trips: TripWithTrend[],
  label: string,
  catalogs: string[]
): string {
  const byVolume = [...trips].sort((a, b) => b.searchVolume - a.searchVolume);

  const renderCatalogBlock = (catalogName: string, prefix: string): string => {
    const catalogTrips = byVolume
      .filter((t) => t.catalog === catalogName)
      .slice(0, MAX_TRIPS_PER_CATALOG_IN_PROMPT);

    if (catalogTrips.length === 0) return `${prefix}: (keine Reisen im Zeitraum)`;

    const lines = catalogTrips
      .map(
        (t) =>
          `  - ${t.title} | ${t.countries.join(", ")} | ab ${t.startDate} | ${t.durationDays} Tage | ~${t.searchVolume.toLocaleString("de-DE")} Suchen/Monat`
      )
      .join("\n");

    return `**${prefix}: "${catalogName}"** (${catalogTrips.length} Reisen im Zeitraum)\n${lines}`;
  };

  let catalogSection: string;
  let comparisonTask: string;

  if (catalogs.length >= 2) {
    catalogSection = [
      renderCatalogBlock(catalogs[0], "Katalog A"),
      renderCatalogBlock(catalogs[1], "Katalog B"),
    ].join("\n\n");

    comparisonTask = `
5. **Katalog-Vergleich** – Worin unterscheiden sich Katalog A und Katalog B in diesem Zeitraum? Welcher Katalog hat stärkere Suchvolumen-Treffer und warum? Konkrete Empfehlung: Wo Budget erhöhen, wo zurückhalten?`;
  } else {
    catalogSection = renderCatalogBlock(catalogs[0] ?? "Alle", "Katalog");
    comparisonTask = "";
  }

  return `Du bist ein erfahrener Reisemarketing-Experte für ein deutsches Reiseunternehmen. Erstelle einen prägnanten, handlungsorientierten Marketing-Forecast auf Deutsch.

**Analysezeitraum:** ${label}
**Gesamt anstehende Reisen:** ${trips.length}

${catalogSection}

**Dein Auftrag – Report (max. 380 Wörter):**

1. **Highlights** – Die 2–3 Reisen mit dem stärksten Buchungspotenzial (konkrete Titel nennen).
2. **Fokus-Empfehlung** – Welche Destinationen prioritär beworben werden sollten und über welche Kanäle.
3. **Timing** – Wann Kampagnen spätestens live sein sollten.
4. **Quick-Win** – Eine sofort umsetzbare Maßnahme.${comparisonTask}

Schreibe direkt, ohne Floskeln. Nutze Markdown mit ## Überschriften und **Fett** für Schlüsselbegriffe.`;
}

/**
 * Calls the Gemini API to generate a marketing forecast report.
 * Falls back to a structured demo message when GEMINI_API_KEY is not set.
 */
async function generateGeminiReport(
  trips: TripWithTrend[],
  label: string,
  catalogs: string[]
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    const highCount = trips.filter((t) => t.trendScore === "high").length;
    const topCountries = [
      ...new Set(
        [...trips]
          .sort((a, b) => b.searchVolume - a.searchVolume)
          .slice(0, 5)
          .flatMap((t) => t.countries)
      ),
    ]
      .slice(0, 3)
      .join(", ");

    const catalogInfo =
      catalogs.length >= 2
        ? `Katalog A: **${catalogs[0]}** (${trips.filter((t) => t.catalog === catalogs[0]).length} Reisen) · Katalog B: **${catalogs[1]}** (${trips.filter((t) => t.catalog === catalogs[1]).length} Reisen)`
        : `Katalog: **${catalogs[0] ?? "k.A."}**`;

    return `## Demo-Modus (kein GEMINI_API_KEY konfiguriert)

${catalogInfo}

Für **${label}** wurden **${trips.length} Reisen** gefunden. **${highCount} Reisen** zeigen hohes Suchvolumen (>5.000/Monat). Stärkste Destinationen: **${topCountries || "k.A."}**.

Setzen Sie \`GEMINI_API_KEY\` in Ihrer \`.env.local\`, um einen vollständigen KI-Vergleichs-Report zu generieren.`;
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: buildGeminiPrompt(trips, label, catalogs),
    });
    return response.text ?? "Kein Text generiert.";
  } catch (err: unknown) {
    console.warn(
      "Gemini API request failed: %s",
      err instanceof Error ? err.constructor.name : typeof err
    );
    return `## Fehler bei der KI-Anfrage\n\nDer Bericht konnte nicht generiert werden. Bitte den **GEMINI_API_KEY** und die Netzwerkverbindung prüfen.`;
  }
}

// ---- Public server actions ----

/**
 * Returns all unique catalog names present in the trip database, sorted alphabetically.
 * Used by the client to populate the catalog selector on mount.
 */
export async function getAvailableCatalogs(): Promise<string[]> {
  const filePath = path.join(process.cwd(), "public", "reisen_datenbank_b2b.json");
  const raw = await fs.readFile(filePath, "utf-8");
  const reisen: Reise[] = JSON.parse(raw);
  return [
    ...new Set(reisen.map((r) => r.Katalog).filter((k): k is string => Boolean(k))),
  ].sort();
}

/**
 * Server action: filters the trip database by catalog(s) and time window,
 * fetches (mocked) keyword volumes and calls Gemini for a catalog-aware report.
 *
 * @param selectedCatalogs - 1 or 2 catalog names to include.
 * @param timeframe        - Resolved time window descriptor from the client.
 */
export async function generateTrendForecast(
  selectedCatalogs: string[],
  timeframe: Timeframe
): Promise<ForecastResult> {
  const filePath = path.join(process.cwd(), "public", "reisen_datenbank_b2b.json");
  const raw = await fs.readFile(filePath, "utf-8");
  const reisen: Reise[] = JSON.parse(raw);

  const { label } = resolveTimeframe(timeframe);

  // 1. Filter by catalog(s)
  const catalogFiltered = filterByCatalogs(reisen, selectedCatalogs);

  // 2. Filter by time window
  const dateFiltered = filterTripsByTimeframe(catalogFiltered, timeframe);

  // 3. Enrich with keyword / search-volume data
  const trips = await fetchKeywordVolumes(dateFiltered);
  trips.sort((a, b) => b.searchVolume - a.searchVolume);

  // 4. Generate AI report
  const report = await generateGeminiReport(trips, label, selectedCatalogs);

  return {
    report,
    trips,
    periodLabel: label,
    totalFound: trips.length,
    catalogs: selectedCatalogs,
  };
}
