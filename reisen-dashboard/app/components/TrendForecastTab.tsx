"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import {
  TrendingUp,
  Minus,
  Sparkles,
  CalendarDays,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Globe,
  Clock,
  BarChart2,
  ChevronDown,
  BookOpen,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  generateTrendForecast,
  getAvailableCatalogs,
  type Timeframe,
  type TimeframeMode,
  type TrendScore,
  type TripWithTrend,
  type ForecastResult,
} from "@/app/actions/trendForecast";
import { formatPrice } from "@/app/lib/utils";

// ---- Catalog colour palette (max 2 catalogs) ----

const CATALOG_PALETTE = [
  {
    label: "Katalog A",
    badgeCls: "bg-violet-100 text-violet-700 border-violet-300",
    chipCls: "bg-violet-600 text-white",
    dotCls: "bg-violet-500",
    checkCls: "ring-violet-500 bg-violet-50",
  },
  {
    label: "Katalog B",
    badgeCls: "bg-sky-100 text-sky-700 border-sky-300",
    chipCls: "bg-sky-600 text-white",
    dotCls: "bg-sky-500",
    checkCls: "ring-sky-500 bg-sky-50",
  },
] as const;

// ---- Trend score config ----

interface TrendConfig {
  label: string;
  sublabel: string;
  icon: React.ReactNode;
  badgeCls: string;
  barCls: string;
  dotCls: string;
}

const TREND_CONFIG: Record<TrendScore, TrendConfig> = {
  high: {
    label: "Hohes Suchvolumen",
    sublabel: ">5.000/Monat",
    icon: <TrendingUp size={12} />,
    badgeCls: "bg-rose-100 text-rose-700 border-rose-200",
    barCls: "bg-rose-500",
    dotCls: "bg-rose-500",
  },
  medium: {
    label: "Mittleres Suchvolumen",
    sublabel: "2.000–5.000/Monat",
    icon: <TrendingUp size={12} />,
    badgeCls: "bg-amber-100 text-amber-700 border-amber-200",
    barCls: "bg-amber-400",
    dotCls: "bg-amber-400",
  },
  low: {
    label: "Geringes Suchvolumen",
    sublabel: "<2.000/Monat",
    icon: <Minus size={12} />,
    badgeCls: "bg-slate-100 text-slate-500 border-slate-200",
    barCls: "bg-slate-300",
    dotCls: "bg-slate-300",
  },
};

// ---- Timeframe option generators ----

const GERMAN_MONTHS = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];

interface MonthOption {
  value: string;
  label: string;
  year: number;
  month: number;
}

interface QuarterOption {
  value: string;
  label: string;
  year: number;
  quarter: number;
}

const QUARTER_RANGES = ["Jan–Mrz", "Apr–Jun", "Jul–Sep", "Okt–Dez"];

function generateMonthOptions(): MonthOption[] {
  const now = new Date();
  const opts: MonthOption[] = [];
  for (let i = 1; i <= 18; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    opts.push({
      value: `${year}-${month}`,
      label: `${GERMAN_MONTHS[month - 1]} ${year}`,
      year,
      month,
    });
  }
  return opts;
}

function generateQuarterOptions(): QuarterOption[] {
  const now = new Date();
  const currentQ = Math.floor(now.getMonth() / 3);
  const opts: QuarterOption[] = [];
  for (let i = 1; i <= 8; i++) {
    const totalQ = currentQ + i;
    const quarter = (totalQ % 4) + 1;
    const year = now.getFullYear() + Math.floor(totalQ / 4);
    opts.push({
      value: `${year}-Q${quarter}`,
      label: `Q${quarter} ${year} (${QUARTER_RANGES[quarter - 1]})`,
      year,
      quarter,
    });
  }
  return opts;
}

// ---- CatalogSelector ----

interface CatalogSelectorProps {
  available: string[];
  loading: boolean;
  selected: string[];
  onChange: (catalogs: string[]) => void;
  disabled: boolean;
}

function CatalogSelector({
  available,
  loading,
  selected,
  onChange,
  disabled,
}: CatalogSelectorProps) {
  const toggle = (catalog: string) => {
    if (selected.includes(catalog)) {
      onChange(selected.filter((c) => c !== catalog));
    } else if (selected.length < 2) {
      onChange([...selected, catalog]);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5">
        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
          Kataloge
        </p>
        <span className="text-[10px] text-slate-400">(max. 2)</span>
        {selected.length > 0 && (
          <span className="ml-auto text-[10px] text-slate-500">
            {selected.length} gewählt
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
          <Loader2 size={12} className="animate-spin" />
          Kataloge werden geladen…
        </div>
      ) : available.length === 0 ? (
        <p className="text-xs text-slate-400 py-2">Keine Kataloge verfügbar.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {available.map((catalog) => {
            const idx = selected.indexOf(catalog);
            const isSelected = idx !== -1;
            const isAtMax = !isSelected && selected.length >= 2;
            const palette = isSelected ? CATALOG_PALETTE[idx] : null;

            return (
              <button
                key={catalog}
                onClick={() => !isAtMax && !disabled && toggle(catalog)}
                disabled={disabled || isAtMax}
                title={isAtMax ? "Maximal 2 Kataloge wählbar" : undefined}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all
                  ${
                    isSelected
                      ? `${palette!.checkCls} ring-2`
                      : isAtMax || disabled
                      ? "border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
                  }`}
              >
                {isSelected && (
                  <span
                    className={`inline-flex items-center justify-center w-4 h-4 rounded-full text-[9px] font-black ${palette!.chipCls}`}
                  >
                    {idx === 0 ? "A" : "B"}
                  </span>
                )}
                <BookOpen size={11} className={isSelected ? "" : "text-slate-400"} />
                {catalog}
              </button>
            );
          })}
        </div>
      )}

      {selected.length === 2 && (
        <p className="text-[10px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-violet-500" />
            {selected[0]}
          </span>
          {" vs. "}
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-sky-500" />
            {selected[1]}
          </span>
        </p>
      )}
    </div>
  );
}

// ---- TimeframeSelector ----

interface TimeframeSelectorProps {
  value: Timeframe;
  onChange: (tf: Timeframe) => void;
  disabled: boolean;
}

function TimeframeSelector({ value, onChange, disabled }: TimeframeSelectorProps) {
  const monthOptions = useMemo(() => generateMonthOptions(), []);
  const quarterOptions = useMemo(() => generateQuarterOptions(), []);

  const setMode = (mode: TimeframeMode) => {
    if (mode === "next-month") {
      onChange({ mode });
      return;
    }
    if (mode === "specific-month") {
      const first = monthOptions[0];
      onChange({ mode, year: first.year, month: first.month });
      return;
    }
    // specific-quarter
    const first = quarterOptions[0];
    onChange({ mode, year: first.year, quarter: first.quarter });
  };

  const modes: { id: TimeframeMode; label: string }[] = [
    { id: "next-month", label: "Nächster Monat" },
    { id: "specific-month", label: "Bestimmter Monat" },
    { id: "specific-quarter", label: "Bestimmtes Quartal" },
  ];

  return (
    <div className="space-y-3">
      {/* Mode pills */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 gap-0.5 flex-wrap">
        {modes.map((m) => {
          const isActive = value.mode === m.id;
          return (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              disabled={disabled}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                isActive
                  ? "bg-white shadow-sm text-slate-900"
                  : "text-slate-500 hover:text-slate-700 hover:bg-white/60"
              } ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Contextual dropdown */}
      {value.mode === "specific-month" && (
        <div className="relative inline-block">
          <select
            disabled={disabled}
            value={`${value.year}-${value.month}`}
            onChange={(e) => {
              const opt = monthOptions.find((o) => o.value === e.target.value);
              if (opt) onChange({ mode: "specific-month", year: opt.year, month: opt.month });
            }}
            className="appearance-none pl-3 pr-9 py-2 text-sm font-semibold rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer disabled:opacity-50"
          >
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            size={14}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
        </div>
      )}

      {value.mode === "specific-quarter" && (
        <div className="relative inline-block">
          <select
            disabled={disabled}
            value={`${value.year}-Q${value.quarter}`}
            onChange={(e) => {
              const opt = quarterOptions.find((o) => o.value === e.target.value);
              if (opt)
                onChange({ mode: "specific-quarter", year: opt.year, quarter: opt.quarter });
            }}
            className="appearance-none pl-3 pr-9 py-2 text-sm font-semibold rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer disabled:opacity-50"
          >
            {quarterOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            size={14}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
        </div>
      )}
    </div>
  );
}

// ---- TrendBar ----

interface TrendBarProps {
  volume: number;
  maxVolume: number;
  score: TrendScore;
}

function TrendBar({ volume, maxVolume, score }: TrendBarProps) {
  const pct = maxVolume > 0 ? Math.round((volume / maxVolume) * 100) : 0;
  const cfg = TREND_CONFIG[score];
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full transition-all ${cfg.barCls}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[11px] font-mono text-slate-400 w-14 text-right shrink-0">
        {volume.toLocaleString("de-DE")}
      </span>
    </div>
  );
}

// ---- TripRow ----

interface TripRowProps {
  trip: TripWithTrend;
  rank: number;
  maxVolume: number;
  /** Index in selectedCatalogs (0 or 1), or -1 when only one catalog. */
  catalogIndex: number;
}

function TripRow({ trip, rank, maxVolume, catalogIndex }: TripRowProps) {
  const trendCfg = TREND_CONFIG[trip.trendScore];
  const catalogPalette = catalogIndex >= 0 ? CATALOG_PALETTE[catalogIndex] : null;

  return (
    <div className="flex flex-col gap-1.5 py-3 border-b border-slate-100 last:border-0">
      <div className="flex items-start gap-3">
        <span className="shrink-0 w-6 h-6 rounded-full bg-slate-100 text-slate-400 text-[11px] font-bold flex items-center justify-center mt-0.5">
          {rank}
        </span>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-800 leading-snug line-clamp-2">
            {trip.title}
          </p>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
            <span className="flex items-center gap-1 text-xs text-slate-500">
              <Globe size={11} />
              {trip.countries.join(", ")}
            </span>
            <span className="flex items-center gap-1 text-xs text-slate-500">
              <CalendarDays size={11} />
              {trip.startDate}
            </span>
            <span className="flex items-center gap-1 text-xs text-slate-500">
              <Clock size={11} />
              {trip.durationDays} Tage
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-1.5">
            {/* Catalog badge – only when 2 catalogs are compared */}
            {catalogPalette && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${catalogPalette.badgeCls}`}
              >
                <span
                  className={`w-3.5 h-3.5 rounded-full text-[8px] font-black flex items-center justify-center ${catalogPalette.chipCls}`}
                >
                  {catalogIndex === 0 ? "A" : "B"}
                </span>
                {catalogPalette.label}
              </span>
            )}

            {/* Trend badge */}
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${trendCfg.badgeCls}`}
            >
              {trendCfg.icon}
              {trendCfg.label}
            </span>

            {trip.price !== null && trip.price > 0 && (
              <span className="text-[11px] text-slate-400">ab {formatPrice(trip.price)}</span>
            )}
          </div>
        </div>
      </div>

      <div className="pl-9">
        <TrendBar volume={trip.searchVolume} maxVolume={maxVolume} score={trip.trendScore} />
        <p className="text-[10px] text-slate-400 mt-0.5 font-mono truncate">{trip.keyword}</p>
      </div>
    </div>
  );
}

// ---- TrendLegend ----

interface TrendLegendProps {
  catalogs: string[];
}

function TrendLegend({ catalogs }: TrendLegendProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
      {(["high", "medium", "low"] as TrendScore[]).map((score) => {
        const cfg = TREND_CONFIG[score];
        return (
          <span key={score} className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${cfg.dotCls}`} />
            {cfg.label}
          </span>
        );
      })}
      {catalogs.length >= 2 && (
        <>
          <span className="text-slate-200">|</span>
          {catalogs.slice(0, 2).map((c, i) => (
            <span key={c} className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${CATALOG_PALETTE[i].dotCls}`} />
              {CATALOG_PALETTE[i].label}: {c}
            </span>
          ))}
        </>
      )}
    </div>
  );
}

// ---- Status badge ----

type Status = "idle" | "loading" | "done" | "error";

const STATUS_CONFIG: Record<Status, { label: string; icon: React.ReactNode; cls: string }> = {
  idle: { label: "Bereit", icon: <Sparkles size={12} />, cls: "bg-slate-100 text-slate-500" },
  loading: { label: "Wird generiert...", icon: <Loader2 size={12} className="animate-spin" />, cls: "bg-indigo-100 text-indigo-600" },
  done: { label: "Abgeschlossen", icon: <CheckCircle2 size={12} />, cls: "bg-emerald-100 text-emerald-600" },
  error: { label: "Fehler", icon: <AlertCircle size={12} />, cls: "bg-rose-100 text-rose-600" },
};

// ---- Idle empty state ----

interface IdleStateProps {
  catalogsSelected: boolean;
}

function IdleState({ catalogsSelected }: IdleStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-4 text-center text-slate-300">
      <BarChart2 size={48} />
      <div>
        <p className="text-sm font-semibold text-slate-400">
          {catalogsSelected
            ? "Zeitraum wählen und Forecast starten"
            : "Zuerst mindestens einen Katalog auswählen"}
        </p>
        <p className="text-xs text-slate-300 mt-1 max-w-xs mx-auto">
          {catalogsSelected
            ? "Die KI analysiert die anstehenden Reisen der gewählten Kataloge und erstellt gezielte Empfehlungen."
            : "Wähle 1–2 Kataloge und einen Zeitraum, um den Trend-Report zu generieren."}
        </p>
      </div>
    </div>
  );
}

// ---- Stat chip ----

interface StatProps {
  label: string;
  value: string;
  accent: "indigo" | "rose" | "amber" | "violet" | "sky";
}

const ACCENT_CLS: Record<StatProps["accent"], string> = {
  indigo: "text-indigo-600",
  rose: "text-rose-600",
  amber: "text-amber-600",
  violet: "text-violet-600",
  sky: "text-sky-600",
};

function Stat({ label, value, accent }: StatProps) {
  return (
    <div className="flex flex-col">
      <span className={`text-base font-extrabold ${ACCENT_CLS[accent]}`}>{value}</span>
      <span className="text-[11px] text-slate-400">{label}</span>
    </div>
  );
}

// ---- Main component ----

/**
 * Marketing & Trend Forecast tab.
 *
 * The user selects up to 2 catalogs and a time window, then triggers a server
 * action that filters upcoming trips, fetches (mocked) keyword volumes and
 * generates a catalog-aware AI marketing report via Gemini.
 */
export default function TrendForecastTab() {
  // Available catalogs (loaded once on mount from the server action)
  const [availableCatalogs, setAvailableCatalogs] = useState<string[]>([]);
  const [catalogsLoading, setCatalogsLoading] = useState(true);

  // User selections
  const [selectedCatalogs, setSelectedCatalogs] = useState<string[]>([]);
  const [timeframe, setTimeframe] = useState<Timeframe>({ mode: "next-month" });

  // Analysis state
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<ForecastResult | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  // Load available catalogs on mount
  useEffect(() => {
    getAvailableCatalogs()
      .then(setAvailableCatalogs)
      .catch((err: unknown) => {
        console.warn(
          "TrendForecastTab: failed to load catalogs: %s",
          err instanceof Error ? err.constructor.name : typeof err
        );
      })
      .finally(() => setCatalogsLoading(false));
  }, []);

  const isLoading = status === "loading";
  const canGenerate = selectedCatalogs.length > 0 && !isLoading;

  const handleGenerate = useCallback(async () => {
    if (!canGenerate) return;
    setStatus("loading");
    setResult(null);
    setErrorMsg("");

    try {
      const data = await generateTrendForecast(selectedCatalogs, timeframe);
      setResult(data);
      setStatus("done");
    } catch (err: unknown) {
      const errType = err instanceof Error ? err.constructor.name : typeof err;
      console.warn("TrendForecastTab: server action failed: %s", errType);
      setErrorMsg(`Anfrage fehlgeschlagen (${errType}). Bitte Seite neu laden und erneut versuchen.`);
      setStatus("error");
    }
  }, [canGenerate, selectedCatalogs, timeframe]);

  const handleReset = useCallback(() => {
    setResult(null);
    setStatus("idle");
    setErrorMsg("");
  }, []);

  // Derived display data
  const statusInfo = STATUS_CONFIG[status];
  const maxVolume = result ? Math.max(...result.trips.map((t) => t.searchVolume), 1) : 1;
  const displayTrips = result?.trips.slice(0, 25) ?? [];

  /** Maps each trip's catalog to its index in the result.catalogs array (or -1). */
  const getCatalogIndex = useCallback(
    (trip: TripWithTrend): number => {
      if (!result || result.catalogs.length < 2) return -1;
      return result.catalogs.indexOf(trip.catalog);
    },
    [result]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-sm">
              <TrendingUp size={16} className="text-white" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Marketing &amp; Trend Forecast
            </h2>
          </div>
          <p className="text-sm text-slate-500 ml-10">
            Katalog-Vergleich · KI-Analyse · SEO-Suchvolumen-Forecast
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${statusInfo.cls}`}
        >
          {statusInfo.icon}
          {statusInfo.label}
        </span>
      </div>

      {/* Controls panel */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-5">
        {/* Row 1: Catalog selection */}
        <CatalogSelector
          available={availableCatalogs}
          loading={catalogsLoading}
          selected={selectedCatalogs}
          onChange={(cats) => {
            setSelectedCatalogs(cats);
            if (status === "done") handleReset();
          }}
          disabled={isLoading}
        />

        <div className="h-px bg-slate-100" />

        {/* Row 2: Timeframe + generate button */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
              Analysezeitraum
            </p>
            <TimeframeSelector
              value={timeframe}
              onChange={(tf) => {
                setTimeframe(tf);
                if (status === "done") handleReset();
              }}
              disabled={isLoading}
            />
          </div>

          <div className="flex gap-3 shrink-0">
            {result && (
              <button
                onClick={handleReset}
                disabled={isLoading}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
              >
                <RefreshCw size={14} />
                Zurücksetzen
              </button>
            )}
            <button
              onClick={handleGenerate}
              disabled={!canGenerate}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-extrabold transition-all shadow-sm ${
                !canGenerate
                  ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                  : isLoading
                  ? "bg-indigo-100 text-indigo-400 cursor-not-allowed"
                  : "bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white shadow-indigo-200"
              }`}
            >
              {isLoading ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  Wird analysiert…
                </>
              ) : (
                <>
                  <Sparkles size={15} />
                  Forecast generieren
                </>
              )}
            </button>
          </div>
        </div>

        {/* Validation hint */}
        {selectedCatalogs.length === 0 && !catalogsLoading && (
          <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            Bitte mindestens einen Katalog auswählen, um den Forecast zu starten.
          </p>
        )}

        {/* Stats row after generation */}
        {result && (
          <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-x-6 gap-y-3">
            <Stat label="Reisen gesamt" value={result.totalFound.toString()} accent="indigo" />
            <Stat
              label="Hohes Potenzial"
              value={result.trips.filter((t) => t.trendScore === "high").length.toString()}
              accent="rose"
            />
            <Stat
              label="Mittleres Potenzial"
              value={result.trips.filter((t) => t.trendScore === "medium").length.toString()}
              accent="amber"
            />
            {result.catalogs.length >= 2 && (
              <>
                <Stat
                  label={`${CATALOG_PALETTE[0].label}: ${result.catalogs[0]}`}
                  value={result.trips
                    .filter((t) => t.catalog === result.catalogs[0])
                    .length.toString()}
                  accent="violet"
                />
                <Stat
                  label={`${CATALOG_PALETTE[1].label}: ${result.catalogs[1]}`}
                  value={result.trips
                    .filter((t) => t.catalog === result.catalogs[1])
                    .length.toString()}
                  accent="sky"
                />
              </>
            )}
            <Stat label="Zeitraum" value={result.periodLabel} accent="indigo" />
          </div>
        )}
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-12 flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100 flex items-center justify-center">
            <Loader2 size={24} className="text-indigo-500 animate-spin" />
          </div>
          <div className="text-center">
            <p className="text-sm font-semibold text-slate-700">Daten werden analysiert…</p>
            <p className="text-xs text-slate-400 mt-1">
              Kataloge filtern · Reisen sortieren · Keyword-Daten laden · KI-Report erstellen
            </p>
          </div>
        </div>
      )}

      {/* Error state */}
      {status === "error" && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 flex items-start gap-3">
          <AlertCircle size={18} className="text-rose-500 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-rose-700">Fehler bei der Analyse</p>
            <p className="text-xs text-rose-600 mt-1">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Results */}
      {status === "done" && result && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
          {/* AI Report */}
          <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 bg-gradient-to-r from-violet-50 to-indigo-50 flex items-center gap-2 shrink-0">
              <Sparkles size={14} className="text-indigo-400" />
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                KI-{result.catalogs.length >= 2 ? "Vergleichs-" : ""}Report
              </span>
              {result.catalogs.length >= 2 && (
                <div className="flex items-center gap-1.5 ml-1">
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${CATALOG_PALETTE[0].badgeCls}`}>
                    A
                  </span>
                  <span className="text-[10px] text-slate-400">vs.</span>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${CATALOG_PALETTE[1].badgeCls}`}>
                    B
                  </span>
                </div>
              )}
              <span className="ml-auto text-[10px] text-slate-400">{result.periodLabel}</span>
            </div>

            <div className="flex-1 overflow-y-auto p-5 prose prose-sm prose-slate max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{result.report}</ReactMarkdown>
            </div>

            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 shrink-0">
              <p className="text-[11px] text-slate-400">
                Generiert mit Gemini &middot; Keyword-Daten: Mock (Sistrix-Platzhalter)
              </p>
            </div>
          </div>

          {/* Trip list */}
          <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <BarChart2 size={14} className="text-slate-400" />
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Top-Reisen nach Suchvolumen
                </span>
              </div>
              <span className="text-[11px] text-slate-400">
                {Math.min(displayTrips.length, 25)} von {result.totalFound}
              </span>
            </div>

            <div className="px-4 py-2.5 border-b border-slate-100 shrink-0">
              <TrendLegend catalogs={result.catalogs} />
            </div>

            <div className="flex-1 overflow-y-auto px-4 max-h-[580px]">
              {displayTrips.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
                  <CalendarDays size={32} className="text-slate-200" />
                  <p className="text-sm text-slate-400">
                    Keine Reisen im gewählten Zeitraum gefunden.
                  </p>
                </div>
              ) : (
                displayTrips.map((trip, i) => (
                  <TripRow
                    key={`${trip.title}-${trip.startDate}-${i}`}
                    trip={trip}
                    rank={i + 1}
                    maxVolume={maxVolume}
                    catalogIndex={getCatalogIndex(trip)}
                  />
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Idle state */}
      {status === "idle" && (
        <IdleState catalogsSelected={selectedCatalogs.length > 0} />
      )}
    </div>
  );
}
