"use client";

import { useState, useMemo, useCallback, useEffect } from "react";
import {
  MapIcon,
  LayoutGrid,
  CalendarDays,
  Scale,
  SearchX,
  Megaphone,
  Loader2,
  Database,
  BarChart2,
  TrendingUp,
} from "lucide-react";
import type { Reise, Reisekategorie } from "@/app/types/reise";
import { extractUniqueSorted, detectReisekategorie } from "@/app/lib/utils";
import FilterSidebar from "@/app/components/FilterSidebar";
import ReiseCard from "@/app/components/ReiseCard";
import ReiseModal from "@/app/components/ReiseModal";
import KalenderAnsicht from "@/app/components/KalenderAnsicht";
import Werkbank from "@/app/components/Werkbank";
import MarketingTab from "@/app/components/MarketingTab";
import AnalyseTab from "@/app/components/AnalyseTab";
import TrendForecastTab from "@/app/components/TrendForecastTab";

type ActiveTab = "grid" | "calendar" | "werkbank" | "analyse" | "marketing" | "forecast";

const TABS: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
  { id: "grid",      label: "Katalog-Grid",    icon: <LayoutGrid   size={14} /> },
  { id: "calendar",  label: "Kalender",         icon: <CalendarDays size={14} /> },
  { id: "werkbank",  label: "Werkbank",         icon: <Scale        size={14} /> },
  { id: "analyse",   label: "Katalog-Analyse",  icon: <BarChart2    size={14} /> },
  { id: "marketing", label: "Marketing",        icon: <Megaphone    size={14} /> },
  { id: "forecast",  label: "Trend Forecast",   icon: <TrendingUp   size={14} /> },
];

// ---- Loading screen ----

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-6">
      <div className="flex flex-col items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg">
          <Database size={28} className="text-white" />
        </div>
        <div className="text-center">
          <h2 className="text-xl font-bold text-slate-800">Datenbank wird geladen</h2>
          <p className="text-sm text-slate-400 mt-1">Reisekatalog wird vorbereitet&hellip;</p>
        </div>
      </div>
      <Loader2 size={28} className="text-indigo-400 animate-spin" />
    </div>
  );
}

// ---- Empty state ----

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center gap-4">
      <SearchX size={56} className="text-slate-200" />
      <div>
        <p className="text-lg font-semibold text-slate-400">Keine Reisen gefunden</p>
        <p className="text-sm text-slate-400 mt-1">Bitte passen Sie die Filterkriterien an.</p>
      </div>
    </div>
  );
}

// ---- Main page ----

export default function Home() {
  // ---- Data loading ----
  const [reiseDaten, setReiseDaten] = useState<Reise[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/reisen_datenbank_b2b.json")
      .then((res) => {
        if (!res.ok) {
          throw new Error("HTTP " + res.status);
        }
        return res.json() as Promise<Reise[]>;
      })
      .then((data) => {
        setReiseDaten(data);
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        const type = err instanceof Error ? err.constructor.name : typeof err;
        setLoadError(`Fehler beim Laden der Datenbank (${type})`);
        setIsLoading(false);
      });
  }, []);

  // ---- Derived filter options (computed once after load) ----
  const allLaender = useMemo(
    () => extractUniqueSorted(reiseDaten.map((r) => r.Ziellaender)),
    [reiseDaten]
  );
  const allAktivitaeten = useMemo(
    () => extractUniqueSorted(reiseDaten.map((r) => r.Aktivitaeten_Tags)),
    [reiseDaten]
  );

  // ---- UI state ----
  const [activeTab, setActiveTab] = useState<ActiveTab>("grid");

  // ---- Filter state ----
  const [selectedLaender, setSelectedLaender] = useState<Set<string>>(new Set());
  const [selectedAktivitaeten, setSelectedAktivitaeten] = useState<Set<string>>(new Set());
  const [selectedReisekategorien, setSelectedReisekategorien] = useState<Set<Reisekategorie>>(new Set());

  // ---- Comparison state ----
  const [selectedTrips, setSelectedTrips] = useState<Reise[]>([]);

  // ---- Modal state ----
  const [modalReise, setModalReise] = useState<Reise | null>(null);

  // ---- Filter handlers ----

  const toggleLand = useCallback((land: string) => {
    setSelectedLaender((prev) => {
      const next = new Set(prev);
      next.has(land) ? next.delete(land) : next.add(land);
      return next;
    });
  }, []);

  const toggleAktivitaet = useCallback((aktivitaet: string) => {
    setSelectedAktivitaeten((prev) => {
      const next = new Set(prev);
      next.has(aktivitaet) ? next.delete(aktivitaet) : next.add(aktivitaet);
      return next;
    });
  }, []);

  const toggleReisekategorie = useCallback((kat: Reisekategorie) => {
    setSelectedReisekategorien((prev) => {
      const next = new Set(prev);
      next.has(kat) ? next.delete(kat) : next.add(kat);
      return next;
    });
  }, []);

  const resetFilters = useCallback(() => {
    setSelectedLaender(new Set());
    setSelectedAktivitaeten(new Set());
    setSelectedReisekategorien(new Set());
  }, []);

  // ---- Comparison handlers ----

  const toggleComparison = useCallback((reise: Reise) => {
    setSelectedTrips((prev) => {
      const exists = prev.some((r) => r.Reise_Titel === reise.Reise_Titel);
      return exists
        ? prev.filter((r) => r.Reise_Titel !== reise.Reise_Titel)
        : [...prev, reise];
    });
  }, []);

  const removeFromComparison = useCallback((reise: Reise) => {
    setSelectedTrips((prev) => prev.filter((r) => r.Reise_Titel !== reise.Reise_Titel));
  }, []);

  const isInComparison = useCallback(
    (reise: Reise) => selectedTrips.some((r) => r.Reise_Titel === reise.Reise_Titel),
    [selectedTrips]
  );

  // ---- Filtered data ----

  const filteredReisen = useMemo(() => {
    return reiseDaten.filter((reise) => {
      if (
        selectedLaender.size > 0 &&
        !reise.Ziellaender.some((l) => selectedLaender.has(l))
      ) return false;

      if (
        selectedAktivitaeten.size > 0 &&
        !reise.Aktivitaeten_Tags.some((a) => selectedAktivitaeten.has(a))
      ) return false;

      if (
        selectedReisekategorien.size > 0 &&
        !selectedReisekategorien.has(detectReisekategorie(reise))
      ) return false;

      return true;
    });
  }, [reiseDaten, selectedLaender, selectedAktivitaeten, selectedReisekategorien]);

  // ---- Early returns ----

  if (isLoading) return <LoadingScreen />;

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-3 max-w-sm">
          <p className="text-lg font-semibold text-slate-700">{loadError}</p>
          <p className="text-sm text-slate-400">
            Bitte stellen Sie sicher, dass die Datei{" "}
            <code className="font-mono text-xs bg-slate-100 px-1 rounded">
              reisen_datenbank_b2b.json
            </code>{" "}
            im <code className="font-mono text-xs bg-slate-100 px-1 rounded">public/</code> Ordner liegt.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors"
          >
            Erneut versuchen
          </button>
        </div>
      </div>
    );
  }

  const isWerkbank  = activeTab === "werkbank";
  const isAnalyse   = activeTab === "analyse";
  const isMarketing = activeTab === "marketing";
  const isForecast  = activeTab === "forecast";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header with tab navigation */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-screen-2xl mx-auto px-6">
          {/* Top row: logo + title */}
          <div className="flex items-center justify-between py-3 gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-sm shrink-0">
                <MapIcon size={18} className="text-white" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-slate-900 leading-tight">
                  Reisen B2B Katalog
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  {filteredReisen.length} von {reiseDaten.length} Reisen
                </p>
              </div>
            </div>

            {/* Comparison counter badge */}
            {selectedTrips.length > 0 && (
              <button
                onClick={() => setActiveTab("werkbank")}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors shadow-sm"
              >
                <Scale size={13} />
                Werkbank ({selectedTrips.length})
              </button>
            )}
          </div>

          {/* Tab row */}
          <div className="flex gap-1 pb-0 -mb-px">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              const badge =
                tab.id === "werkbank" && selectedTrips.length > 0
                  ? selectedTrips.length
                  : null;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all rounded-t-lg ${
                    isActive
                      ? "border-indigo-500 text-indigo-600 bg-indigo-50/60"
                      : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                  }`}
                  aria-current={isActive ? "page" : undefined}
                >
                  {tab.icon}
                  {tab.label}
                  {badge !== null && (
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Body: sidebar only on Grid/Calendar tabs */}
      <div className="max-w-screen-2xl mx-auto px-6 py-8">
        {isForecast ? (
          /* Trend Forecast: full-width, server-action driven */
          <TrendForecastTab />
        ) : isMarketing ? (
          /* Marketing: full-width, no sidebar */
          <MarketingTab reiseDaten={reiseDaten} />
        ) : isAnalyse ? (
          /* Katalog-Analyse: full-width BI dashboard */
          <AnalyseTab
            reiseDaten={reiseDaten}
            onToggleComparison={toggleComparison}
            isInComparison={isInComparison}
          />
        ) : isWerkbank ? (
          /* Werkbank: full-width, no sidebar */
          <Werkbank
            selectedTrips={selectedTrips}
            allTags={allAktivitaeten}
            onRemove={removeFromComparison}
            onOpenModal={setModalReise}
          />
        ) : (
          /* Grid + Calendar: sidebar + content layout */
          <div className="flex gap-7 items-start">
            <FilterSidebar
              allLaender={allLaender}
              allAktivitaeten={allAktivitaeten}
              selectedLaender={selectedLaender}
              selectedAktivitaeten={selectedAktivitaeten}
              selectedReisekategorien={selectedReisekategorien}
              onToggleLand={toggleLand}
              onToggleAktivitaet={toggleAktivitaet}
              onToggleReisekategorie={toggleReisekategorie}
              onReset={resetFilters}
              filteredCount={filteredReisen.length}
              totalCount={reiseDaten.length}
            />

            <main className="flex-1 min-w-0">
              {/* Katalog-Grid */}
              {activeTab === "grid" && (
                filteredReisen.length === 0 ? (
                  <EmptyState />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                    {filteredReisen.map((reise, index) => (
                      <ReiseCard
                        key={`${reise.Reise_Titel}-${index}`}
                        reise={reise}
                        allTags={allAktivitaeten}
                        onClick={setModalReise}
                        onToggleComparison={toggleComparison}
                        isInComparison={isInComparison(reise)}
                      />
                    ))}
                  </div>
                )
              )}

              {/* Kalender */}
              {activeTab === "calendar" && (
                <KalenderAnsicht
                  reisen={filteredReisen}
                  onSelect={setModalReise}
                  onToggleComparison={toggleComparison}
                  isInComparison={isInComparison}
                />
              )}
            </main>
          </div>
        )}
      </div>

      {/* Detail modal */}
      {modalReise !== null && (
        <ReiseModal
          reise={modalReise}
          allTags={allAktivitaeten}
          onClose={() => setModalReise(null)}
        />
      )}
    </div>
  );
}
