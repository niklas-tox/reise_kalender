"use client";

import { useEffect, useState } from "react";
import { X, Hotel, CheckCircle2, BookOpen, MapIcon } from "lucide-react";
import type { Reise } from "@/app/types/reise";
import StarRating from "@/app/components/StarRating";
import ActivityBadge from "@/app/components/ActivityBadge";
import TerminBadge from "@/app/components/TerminBadge";
import AccordionDay from "@/app/components/AccordionDay";
import PriceDisplay from "@/app/components/PriceDisplay";
import { getBadgeColor } from "@/app/lib/utils";

type ItineraryTab = "verlauf" | "katalogtext";

interface ReiseModalProps {
  reise: Reise;
  allTags: string[];
  onClose: () => void;
}

/**
 * Full-screen overlay modal showing the complete details of a travel offer.
 * The right column has two tabs: itinerary accordion and raw catalogue text.
 * Closes on backdrop click or Escape key.
 */
export default function ReiseModal({ reise, allTags, onClose }: ReiseModalProps) {
  const [activeTab, setActiveTab] = useState<ItineraryTab>("verlauf");

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const hasVerlauf = reise.Reiseverlauf_Tage.length > 0;
  const hasKatalogtext = !!reise.Original_Katalog_Text?.trim();
  const showRightColumn = hasVerlauf || hasKatalogtext;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:p-8 bg-black/40 backdrop-blur-sm overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={reise.Reise_Titel}
    >
      <div className="relative w-full max-w-5xl bg-white rounded-3xl shadow-2xl my-auto">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 inline-flex items-center justify-center w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
          aria-label="Modal schliessen"
        >
          <X size={18} />
        </button>

        {/* Modal header */}
        <div className="px-7 pt-7 pb-5 border-b border-slate-100">
          <div className="flex items-start gap-3 pr-10">
            <div className="h-2 w-2 rounded-full bg-indigo-500 mt-2 shrink-0" />
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 leading-snug">
                {reise.Reise_Titel}
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2">
                {reise.Ziellaender.length > 0 && (
                  <span className="text-sm text-slate-500">
                    {reise.Ziellaender.join(" · ")}
                  </span>
                )}
                <span className="text-sm text-slate-400">{reise.Dauer_Tage} Tage</span>
                <PriceDisplay price={reise.Preis_Basis_Euro} showPerPerson size="md" />
              </div>
            </div>
          </div>
        </div>

        <div className="px-7 py-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left column: hotel info + activities + inclusions + termine */}
          <div className="space-y-6">
            {/* Hotel */}
            <section>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">
                Unterkunft
              </h3>
              <div className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <Hotel size={18} className="text-slate-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    {reise.Hotel_Name || "Hotel nicht angegeben"}
                  </p>
                  <div className="mt-1.5">
                    <StarRating value={reise.Hotel_Sterne} size="md" />
                  </div>
                </div>
              </div>
            </section>

            {/* Activities */}
            {reise.Aktivitaeten_Tags.length > 0 && (
              <section>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">
                  Aktivitaeten
                </h3>
                <div className="flex flex-wrap gap-2">
                  {reise.Aktivitaeten_Tags.map((tag) => (
                    <ActivityBadge
                      key={tag}
                      tag={tag}
                      colorClass={getBadgeColor(tag, allTags)}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Inclusions */}
            {reise.Inklusivleistungen.length > 0 && (
              <section>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">
                  Inklusivleistungen
                </h3>
                <ul className="space-y-2">
                  {reise.Inklusivleistungen.map((item, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm text-slate-600">
                      <CheckCircle2 size={15} className="text-emerald-500 mt-0.5 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Termine */}
            {reise.Reisetermine.length > 0 && (
              <section>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">
                  Reisetermine
                </h3>
                <div className="flex flex-wrap gap-2">
                  {reise.Reisetermine.map((termin, i) => (
                    <TerminBadge key={i} termin={termin} />
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right column: tabbed itinerary / catalogue text */}
          {showRightColumn && (
            <div className="flex flex-col min-h-0">
              {/* Tab bar */}
              <div className="flex gap-1 p-1 bg-slate-100 rounded-xl mb-4 w-fit">
                <button
                  onClick={() => setActiveTab("verlauf")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    activeTab === "verlauf"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  <MapIcon size={13} />
                  Reiseverlauf
                </button>
                <button
                  onClick={() => setActiveTab("katalogtext")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    activeTab === "katalogtext"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  <BookOpen size={13} />
                  Original Katalogtext
                </button>
              </div>

              {/* Tab: Reiseverlauf */}
              {activeTab === "verlauf" && (
                <div>
                  {hasVerlauf ? (
                    <div className="space-y-2">
                      {reise.Reiseverlauf_Tage.map((day) => (
                        <AccordionDay key={day.Tag} day={day} />
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-400 italic py-4">
                      Kein Reiseverlauf hinterlegt.
                    </p>
                  )}
                </div>
              )}

              {/* Tab: Original Katalogtext */}
              {activeTab === "katalogtext" && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-100 flex items-center gap-2">
                    <BookOpen size={13} className="text-slate-400" />
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      {reise.Katalog || "Katalogtext"}
                    </span>
                  </div>
                  {hasKatalogtext ? (
                    <div className="p-4 max-h-[480px] overflow-y-auto">
                      <pre className="text-xs text-slate-600 leading-relaxed font-mono whitespace-pre-wrap break-words">
                        {reise.Original_Katalog_Text}
                      </pre>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-400 italic p-4">
                      Kein Katalogtext hinterlegt.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
