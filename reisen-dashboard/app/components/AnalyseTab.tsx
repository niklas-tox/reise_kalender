"use client";

import { useState, useMemo } from "react";
import {
  BarChart2,
  Euro,
  Clock,
  Hash,
  HelpCircle,
  ChevronDown,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Scale,
  Check,
  Building2,
  Map as MapIcon,
  Ship,
  Umbrella,
  Activity,
  Plane,
  Snowflake,
  Bus,
  AlertCircle,
  Search,
  BadgePercent,
  CircleDollarSign,
  X,
} from "lucide-react";
import type { Reise, Reisekategorie } from "@/app/types/reise";
import {
  ALL_REISEKATEGORIEN,
  REISEKATEGORIE_META,
  detectReisekategorie,
  formatPrice,
  isAufAnfrage,
} from "@/app/lib/utils";

// ---- Types ----

interface AnalyseTabProps {
  reiseDaten: Reise[];
  onToggleComparison: (reise: Reise) => void;
  isInComparison: (reise: Reise) => boolean;
}

type SortField = "titel" | "reiseart" | "dauer" | "preis";
type SortDir = "asc" | "desc";

// ---- Icon map ----

const KATEGORIE_ICON: Record<Reisekategorie, React.ComponentType<{ size?: number; className?: string }>> = {
  "Städtereisen":           Building2,
  "Rund- & Studienreisen":  MapIcon,
  "Flusskreuzfahrten":      Ship,
  "Urlaubsreisen":          Umbrella,
  "Aktivreisen":            Activity,
  "Flugreisen":             Plane,
  "Winterreisen":           Snowflake,
  "Busreisen":              Bus,
  "Sonstiges":              HelpCircle,
};

// ---- Price buckets ----

const PRICE_BUCKETS = [
  { label: "Auf Anfrage",   color: "bg-slate-300",    test: (p: number | null) => isAufAnfrage(p) },
  { label: "< 500 €",       color: "bg-emerald-400",  test: (p: number | null) => !isAufAnfrage(p) && p! < 500 },
  { label: "500 – 1.000 €", color: "bg-blue-400",     test: (p: number | null) => !isAufAnfrage(p) && p! >= 500 && p! < 1000 },
  { label: "1.000 – 2.000 €",color: "bg-violet-400",  test: (p: number | null) => !isAufAnfrage(p) && p! >= 1000 && p! < 2000 },
  { label: "> 2.000 €",     color: "bg-orange-400",   test: (p: number | null) => !isAufAnfrage(p) && p! >= 2000 },
];

// ---- Sub-components ----

interface KpiCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  accent: string;
}

function KpiCard({ icon, label, value, sub, accent }: KpiCardProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex items-start gap-4">
      <div className={`w-10 h-10 rounded-xl ${accent} flex items-center justify-center shrink-0`}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs text-slate-500 font-medium">{label}</p>
        <p className="text-2xl font-extrabold text-slate-900 leading-tight mt-0.5 truncate">{value}</p>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

interface BarRowProps {
  label: string;
  count: number;
  total: number;
  color: string;
  extra?: string;
}

function BarRow({ label, count, total, color, extra }: BarRowProps) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="flex items-center gap-3 group">
      <span className="w-36 text-xs text-slate-600 font-medium shrink-0 truncate">{label}</span>
      <div className="flex-1 bg-slate-100 rounded-full h-2.5 overflow-hidden">
        <div
          className={`h-full rounded-full ${color} transition-all duration-500`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-16 text-right text-xs text-slate-500 tabular-nums shrink-0">
        {count} <span className="text-slate-300">({pct}%)</span>
        {extra && <span className="block text-slate-400">{extra}</span>}
      </span>
    </div>
  );
}

interface SortButtonProps {
  field: SortField;
  label: string;
  current: SortField;
  dir: SortDir;
  onSort: (f: SortField) => void;
}

function SortButton({ field, label, current, dir, onSort }: SortButtonProps) {
  const active = current === field;
  return (
    <button
      onClick={() => onSort(field)}
      className={`flex items-center gap-1 text-xs font-semibold transition-colors ${
        active ? "text-indigo-600" : "text-slate-500 hover:text-slate-800"
      }`}
    >
      {label}
      {active ? (
        dir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />
      ) : (
        <ArrowUpDown size={12} className="opacity-30" />
      )}
    </button>
  );
}

// ---- Toggle switch ----

interface ToggleSwitchProps {
  label: string;
  active: boolean;
  onToggle: () => void;
  icon: React.ReactNode;
  activeClass?: string;
}

function ToggleSwitch({ label, active, onToggle, icon, activeClass = "bg-indigo-600 border-indigo-600 text-white" }: ToggleSwitchProps) {
  return (
    <button
      onClick={onToggle}
      aria-pressed={active}
      className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all select-none ${
        active
          ? activeClass
          : "bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
      }`}
    >
      {/* Pill track */}
      <span
        className={`relative inline-flex w-7 h-4 rounded-full transition-colors shrink-0 ${
          active ? "bg-white/30" : "bg-slate-200"
        }`}
      >
        <span
          className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-all duration-200 ${
            active ? "left-3.5" : "left-0.5"
          }`}
        />
      </span>
      {icon}
      {label}
    </button>
  );
}

// ---- Main component ----

/**
 * Self-contained Business Intelligence dashboard tab.
 * Manages its own filter state (Katalog + Reisekategorie).
 * Computes KPIs, chart data and a sortable/selectable table from the filtered set.
 */
export default function AnalyseTab({ reiseDaten, onToggleComparison, isInComparison }: AnalyseTabProps) {
  // ---- Filter state ----
  const [selectedKatalog, setSelectedKatalog] = useState<string>("");
  const [selectedKategorien, setSelectedKategorien] = useState<Set<Reisekategorie>>(new Set());
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [onlyFestpreis, setOnlyFestpreis] = useState(false);
  const [onlyFruehbucher, setOnlyFruehbucher] = useState(false);
  const [sortField, setSortField] = useState<SortField>("preis");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  // ---- Derived: unique Kataloge ----
  const allKataloge = useMemo(
    () => [...new Set(reiseDaten.map((r) => r.Katalog).filter(Boolean))].sort(),
    [reiseDaten]
  );

  // ---- Toggle category filter ----
  function toggleKategorie(kat: Reisekategorie) {
    setSelectedKategorien((prev) => {
      const next = new Set(prev);
      next.has(kat) ? next.delete(kat) : next.add(kat);
      return next;
    });
  }

  // ---- Handle sort ----
  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  }

  // ---- Filtered + sorted data ----
  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return reiseDaten.filter((r) => {
      if (selectedKatalog && r.Katalog !== selectedKatalog) return false;
      if (selectedKategorien.size > 0 && !selectedKategorien.has(detectReisekategorie(r))) return false;

      if (query) {
        const inTitle    = r.Reise_Titel.toLowerCase().includes(query);
        const inLaender  = r.Ziellaender.some((l) => l.toLowerCase().includes(query));
        const inText     = r.Original_Katalog_Text.toLowerCase().includes(query);
        if (!inTitle && !inLaender && !inText) return false;
      }

      if (onlyFestpreis && isAufAnfrage(r.Preis_Basis_Euro)) return false;

      if (onlyFruehbucher) {
        const haystack = [
          r.Reise_Titel,
          ...r.Inklusivleistungen,
          r.Original_Katalog_Text,
        ].join(" ").toLowerCase();
        if (!haystack.includes("frühbucher")) return false;
      }

      return true;
    });
  }, [reiseDaten, selectedKatalog, selectedKategorien, searchQuery, onlyFestpreis, onlyFruehbucher]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "titel":
          cmp = a.Reise_Titel.localeCompare(b.Reise_Titel);
          break;
        case "reiseart":
          cmp = detectReisekategorie(a).localeCompare(detectReisekategorie(b));
          break;
        case "dauer":
          cmp = (a.Dauer_Tage ?? 0) - (b.Dauer_Tage ?? 0);
          break;
        case "preis": {
          const pa = isAufAnfrage(a.Preis_Basis_Euro) ? Infinity : (a.Preis_Basis_Euro ?? Infinity);
          const pb = isAufAnfrage(b.Preis_Basis_Euro) ? Infinity : (b.Preis_Basis_Euro ?? Infinity);
          cmp = pa - pb;
          break;
        }
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [filtered, sortField, sortDir]);

  // ---- KPIs ----
  const kpis = useMemo(() => {
    const priced = filtered.filter((r) => !isAufAnfrage(r.Preis_Basis_Euro));
    const avgPrice =
      priced.length > 0
        ? Math.round(priced.reduce((s, r) => s + (r.Preis_Basis_Euro ?? 0), 0) / priced.length)
        : null;
    const avgDauer =
      filtered.length > 0
        ? +(filtered.reduce((s, r) => s + (r.Dauer_Tage ?? 0), 0) / filtered.length).toFixed(1)
        : 0;
    const aufAnfrageCount = filtered.filter((r) => isAufAnfrage(r.Preis_Basis_Euro)).length;
    return { total: filtered.length, avgPrice, avgDauer, aufAnfrageCount };
  }, [filtered]);

  // ---- Price distribution ----
  const priceDistribution = useMemo(() =>
    PRICE_BUCKETS.map((b) => ({
      ...b,
      count: filtered.filter((r) => b.test(r.Preis_Basis_Euro)).length,
    })),
    [filtered]
  );

  // ---- Kategorie distribution ----
  const kategorieDistribution = useMemo(() =>
    ALL_REISEKATEGORIEN
      .map((kat) => ({
        kat,
        count: filtered.filter((r) => detectReisekategorie(r) === kat).length,
      }))
      .filter((e) => e.count > 0)
      .sort((a, b) => b.count - a.count),
    [filtered]
  );

  const hasActiveFilters =
    selectedKatalog !== "" ||
    selectedKategorien.size > 0 ||
    searchQuery.trim() !== "" ||
    onlyFestpreis ||
    onlyFruehbucher;

  return (
    <div className="space-y-7">
      {/* ---- Filter bar ---- */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <BarChart2 size={16} className="text-indigo-500" />
            Katalog-Analyse
          </h2>
          {hasActiveFilters && (
            <button
              onClick={() => {
                setSelectedKatalog("");
                setSelectedKategorien(new Set());
                setSearchQuery("");
                setOnlyFestpreis(false);
                setOnlyFruehbucher(false);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"
            >
              <X size={12} />
              Filter zurücksetzen
            </button>
          )}
        </div>

        {/* Row 1: Katalog + Freitext-Suche + Boolean-Toggles */}
        <div className="flex flex-wrap gap-3 items-end">
          {/* Katalog dropdown */}
          <div className="flex flex-col gap-1.5 min-w-52">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-widest">
              Katalog
            </label>
            <div className="relative">
              <select
                value={selectedKatalog}
                onChange={(e) => setSelectedKatalog(e.target.value)}
                className="w-full appearance-none bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent pr-8 cursor-pointer"
              >
                <option value="">Alle Kataloge ({reiseDaten.length})</option>
                {allKataloge.map((k) => (
                  <option key={k} value={k}>{k}</option>
                ))}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* Freitext-Suche */}
          <div className="flex flex-col gap-1.5 flex-1 min-w-56">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-widest">
              Zielort / Zwischenziel
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="z.B. Paris, Monaco, Prag…"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-8 py-2 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                  aria-label="Suche löschen"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Boolean toggles */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-widest">
              Preisfilter
            </label>
            <div className="flex gap-2">
              <ToggleSwitch
                label="Festpreis"
                active={onlyFestpreis}
                onToggle={() => setOnlyFestpreis((v) => !v)}
                icon={<CircleDollarSign size={13} />}
                activeClass="bg-emerald-600 border-emerald-600 text-white"
              />
              <ToggleSwitch
                label="Frühbucher"
                active={onlyFruehbucher}
                onToggle={() => setOnlyFruehbucher((v) => !v)}
                icon={<BadgePercent size={13} />}
                activeClass="bg-violet-600 border-violet-600 text-white"
              />
            </div>
          </div>
        </div>

        {/* Row 2: Reisekategorie toggles */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-widest">
            Reiseart
          </label>
          <div className="flex flex-wrap gap-1.5">
            {ALL_REISEKATEGORIEN.map((kat) => {
              const active = selectedKategorien.has(kat);
              const meta = REISEKATEGORIE_META[kat];
              const Icon = KATEGORIE_ICON[kat];
              return (
                <button
                  key={kat}
                  onClick={() => toggleKategorie(kat)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                    active
                      ? `${meta.badge} border-current shadow-sm`
                      : "bg-white text-slate-500 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                  aria-pressed={active}
                >
                  <Icon size={12} className={active ? meta.iconColor : "text-slate-400"} />
                  {kat}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ---- KPI cards ---- */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          icon={<Hash size={18} className="text-indigo-600" />}
          label="Reisen in Auswahl"
          value={kpis.total.toLocaleString("de-DE")}
          sub={`von ${reiseDaten.length.toLocaleString("de-DE")} gesamt`}
          accent="bg-indigo-50"
        />
        <KpiCard
          icon={<Euro size={18} className="text-emerald-600" />}
          label="Ø Preis (mit Preis)"
          value={kpis.avgPrice !== null ? formatPrice(kpis.avgPrice) : "—"}
          sub={`${kpis.aufAnfrageCount} Auf Anfrage`}
          accent="bg-emerald-50"
        />
        <KpiCard
          icon={<Clock size={18} className="text-blue-600" />}
          label="Ø Reisedauer"
          value={kpis.avgDauer > 0 ? `${kpis.avgDauer} Tage` : "—"}
          accent="bg-blue-50"
        />
        <KpiCard
          icon={<AlertCircle size={18} className="text-amber-600" />}
          label="Auf Anfrage"
          value={kpis.total > 0 ? `${Math.round((kpis.aufAnfrageCount / kpis.total) * 100)} %` : "—"}
          sub={`${kpis.aufAnfrageCount} Reisen ohne Preis`}
          accent="bg-amber-50"
        />
      </div>

      {/* ---- Charts ---- */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Price distribution */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-800">Preisverteilung</h3>
          <div className="space-y-3">
            {priceDistribution.map((b) => (
              <BarRow
                key={b.label}
                label={b.label}
                count={b.count}
                total={kpis.total}
                color={b.color}
              />
            ))}
          </div>
        </div>

        {/* Kategorie distribution */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-800">Verteilung Reisearten</h3>
          {kategorieDistribution.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-6">Keine Daten</p>
          ) : (
            <div className="space-y-3">
              {kategorieDistribution.map((e) => {
                const meta = REISEKATEGORIE_META[e.kat];
                return (
                  <BarRow
                    key={e.kat}
                    label={e.kat}
                    count={e.count}
                    total={kpis.total}
                    color={meta.badge.split(" ")[0]}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ---- Data table ---- */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Table header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Reisen in Auswahl</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {sorted.length.toLocaleString("de-DE")} Einträge
              {hasActiveFilters && " (gefiltert)"}
            </p>
          </div>
          <p className="text-xs text-slate-400 hidden sm:block">
            Checkbox = zur Werkbank hinzufügen
          </p>
        </div>

        {/* Scrollable table */}
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
              <tr>
                <th className="w-10 px-4 py-3 text-left">
                  <span className="sr-only">Werkbank</span>
                </th>
                <th className="px-4 py-3 text-left">
                  <SortButton field="titel" label="Titel" current={sortField} dir={sortDir} onSort={handleSort} />
                </th>
                <th className="px-4 py-3 text-left hidden md:table-cell">
                  <span className="text-xs font-semibold text-slate-500">Katalog</span>
                </th>
                <th className="px-4 py-3 text-left">
                  <SortButton field="reiseart" label="Reiseart" current={sortField} dir={sortDir} onSort={handleSort} />
                </th>
                <th className="px-4 py-3 text-right">
                  <SortButton field="dauer" label="Dauer" current={sortField} dir={sortDir} onSort={handleSort} />
                </th>
                <th className="px-4 py-3 text-right">
                  <SortButton field="preis" label="Preis" current={sortField} dir={sortDir} onSort={handleSort} />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sorted.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-16 text-center text-slate-400 text-sm">
                    Keine Reisen für diese Filterauswahl gefunden.
                  </td>
                </tr>
              ) : (
                sorted.map((reise, idx) => {
                  const kat = detectReisekategorie(reise);
                  const meta = REISEKATEGORIE_META[kat];
                  const Icon = KATEGORIE_ICON[kat];
                  const inComp = isInComparison(reise);
                  return (
                    <tr
                      key={`${reise.Reise_Titel}-${idx}`}
                      className={`transition-colors ${inComp ? "bg-indigo-50/60" : "hover:bg-slate-50/80"}`}
                    >
                      {/* Werkbank toggle */}
                      <td className="px-4 py-2.5 text-center">
                        <button
                          onClick={() => onToggleComparison(reise)}
                          className={`w-6 h-6 rounded-md border flex items-center justify-center transition-all ${
                            inComp
                              ? "bg-indigo-600 border-indigo-600 text-white"
                              : "border-slate-300 text-slate-300 hover:border-indigo-400 hover:text-indigo-500"
                          }`}
                          title={inComp ? "Aus Werkbank entfernen" : "Zur Werkbank hinzufügen"}
                          aria-label={inComp ? "Aus Werkbank entfernen" : "Zur Werkbank hinzufügen"}
                          aria-pressed={inComp}
                        >
                          {inComp ? <Check size={11} /> : <Scale size={11} />}
                        </button>
                      </td>
                      {/* Title */}
                      <td className="px-4 py-2.5">
                        <span className="font-medium text-slate-800 line-clamp-1 text-xs">
                          {reise.Reise_Titel}
                        </span>
                        {reise.Ziellaender.length > 0 && (
                          <span className="text-xs text-slate-400 line-clamp-1">
                            {reise.Ziellaender.join(", ")}
                          </span>
                        )}
                      </td>
                      {/* Katalog */}
                      <td className="px-4 py-2.5 hidden md:table-cell">
                        <span className="text-xs text-slate-500 line-clamp-1">{reise.Katalog}</span>
                      </td>
                      {/* Reiseart */}
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium border ${meta.badge}`}>
                          <Icon size={10} className={meta.iconColor} />
                          {kat}
                        </span>
                      </td>
                      {/* Dauer */}
                      <td className="px-4 py-2.5 text-right text-xs text-slate-600 tabular-nums font-medium">
                        {reise.Dauer_Tage} T
                      </td>
                      {/* Preis */}
                      <td className="px-4 py-2.5 text-right">
                        {isAufAnfrage(reise.Preis_Basis_Euro) ? (
                          <span className="text-xs text-slate-400 italic">Auf Anfrage</span>
                        ) : (
                          <span className="text-xs font-bold text-slate-800 tabular-nums">
                            {formatPrice(reise.Preis_Basis_Euro)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
