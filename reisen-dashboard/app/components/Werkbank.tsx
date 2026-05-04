"use client";

import { useMemo } from "react";
import { X, Printer, Scale, TrendingDown, TrendingUp, Star } from "lucide-react";
import type { Reise } from "@/app/types/reise";
import StarRating from "@/app/components/StarRating";
import ActivityBadge from "@/app/components/ActivityBadge";
import ReiseartIcon from "@/app/components/ReiseartIcon";
import PriceDisplay from "@/app/components/PriceDisplay";
import {
  detectReiseart,
  calcPreisProTag,
  formatPrice,
  isAufAnfrage,
  getBadgeColor,
} from "@/app/lib/utils";

interface WerkbankProps {
  selectedTrips: Reise[];
  allTags: string[];
  onRemove: (reise: Reise) => void;
  onOpenModal: (reise: Reise) => void;
}

interface KpiCardProps {
  label: string;
  value: string;
  sub?: string;
  icon: React.ReactNode;
  accent?: string;
}

function KpiCard({ label, value, sub, icon, accent = "bg-indigo-50 text-indigo-600" }: KpiCardProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex items-start gap-4">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${accent}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">{label}</p>
        <p className="text-xl font-extrabold text-slate-900 mt-0.5 leading-tight">{value}</p>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

/** Single table cell with consistent padding and alignment. */
function Td({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <td className={`px-4 py-3 text-sm align-top border-b border-slate-100 ${className}`}>
      {children}
    </td>
  );
}

/**
 * Werkbank view: KPI summary cards, side-by-side comparison table and print button.
 * Each column represents one selected trip.
 */
export default function Werkbank({ selectedTrips, allTags, onRemove, onOpenModal }: WerkbankProps) {
  const kpis = useMemo(() => {
    const withPrice = selectedTrips.filter((r) => !isAufAnfrage(r.Preis_Basis_Euro));
    const avgPrice =
      withPrice.length > 0
        ? Math.round(withPrice.reduce((s, r) => s + r.Preis_Basis_Euro!, 0) / withPrice.length)
        : null;

    const ppdValues = selectedTrips
      .map((r) => calcPreisProTag(r.Preis_Basis_Euro, r.Dauer_Tage))
      .filter((v): v is number => v !== null);
    const minPpd = ppdValues.length > 0 ? Math.min(...ppdValues) : null;

    const maxSterne = selectedTrips.reduce(
      (max, r) => (r.Hotel_Sterne !== null && r.Hotel_Sterne > max ? r.Hotel_Sterne : max),
      0
    );

    return { avgPrice, minPpd, maxSterne };
  }, [selectedTrips]);

  if (selectedTrips.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-28 text-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center">
          <Scale size={28} className="text-slate-300" />
        </div>
        <div>
          <p className="text-lg font-semibold text-slate-400">Werkbank ist leer</p>
          <p className="text-sm text-slate-400 mt-1">
            Klicke bei einer Reise auf{" "}
            <span className="font-semibold text-indigo-500">Vergleichen</span>, um sie hier hinzuzufuegen.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          label="Durchschnittspreis Auswahl"
          value={kpis.avgPrice !== null ? formatPrice(kpis.avgPrice) : "Auf Anfrage"}
          sub={`aus ${selectedTrips.filter((r) => !isAufAnfrage(r.Preis_Basis_Euro)).length} Reisen mit Preis`}
          icon={<TrendingUp size={18} />}
          accent="bg-indigo-50 text-indigo-600"
        />
        <KpiCard
          label="Guenstigster Preis/Tag"
          value={kpis.minPpd !== null ? `${formatPrice(kpis.minPpd)} / Tag` : "k.A."}
          sub="bestes Preis-Tages-Verhaeltnis"
          icon={<TrendingDown size={18} />}
          accent="bg-emerald-50 text-emerald-600"
        />
        <KpiCard
          label="Hoechste Sterne-Kategorie"
          value={kpis.maxSterne > 0 ? `${kpis.maxSterne} Sterne` : "k.A."}
          sub="in dieser Auswahl"
          icon={<Star size={18} />}
          accent="bg-amber-50 text-amber-600"
        />
      </div>

      {/* Print button */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">
          {selectedTrips.length} Reise{selectedTrips.length !== 1 ? "n" : ""} im Vergleich
        </p>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold transition-colors shadow-sm"
        >
          <Printer size={15} />
          Angebot drucken
        </button>
      </div>

      {/* Comparison table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full min-w-[600px] text-sm">
          <thead>
            <tr className="border-b border-slate-200">
              {/* Row label column */}
              <th className="w-36 px-4 py-3 text-left text-xs font-bold text-slate-400 uppercase tracking-widest bg-slate-50 sticky left-0 z-10">
                Eigenschaft
              </th>
              {selectedTrips.map((reise) => (
                <th key={reise.Reise_Titel} className="px-4 py-3 text-left min-w-[220px]">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      onClick={() => onOpenModal(reise)}
                      className="font-semibold text-slate-900 text-sm leading-snug text-left hover:text-indigo-700 transition-colors line-clamp-2"
                    >
                      {reise.Reise_Titel}
                    </button>
                    <button
                      onClick={() => onRemove(reise)}
                      className="shrink-0 w-6 h-6 rounded-full bg-slate-100 hover:bg-rose-100 hover:text-rose-500 text-slate-400 flex items-center justify-center transition-colors mt-0.5"
                      aria-label="Aus Vergleich entfernen"
                    >
                      <X size={12} />
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {/* Reiseart */}
            <tr>
              <Td className="bg-slate-50 font-bold text-xs text-slate-400 uppercase tracking-wider sticky left-0">
                Reiseart
              </Td>
              {selectedTrips.map((r) => {
                const art = detectReiseart(r);
                return (
                  <Td key={r.Reise_Titel}>
                    <span className="inline-flex items-center gap-1.5">
                      <ReiseartIcon reiseart={art} size={13} />
                      {art}
                    </span>
                  </Td>
                );
              })}
            </tr>

            {/* Dauer */}
            <tr>
              <Td className="bg-slate-50 font-bold text-xs text-slate-400 uppercase tracking-wider sticky left-0">
                Dauer
              </Td>
              {selectedTrips.map((r) => (
                <Td key={r.Reise_Titel}>{r.Dauer_Tage} Tage</Td>
              ))}
            </tr>

            {/* Sterne */}
            <tr>
              <Td className="bg-slate-50 font-bold text-xs text-slate-400 uppercase tracking-wider sticky left-0">
                Hotel-Sterne
              </Td>
              {selectedTrips.map((r) => (
                <Td key={r.Reise_Titel}>
                  <div className="flex flex-col gap-0.5">
                    <StarRating value={r.Hotel_Sterne} size="sm" />
                    {r.Hotel_Name && (
                      <span className="text-xs text-slate-400 leading-tight">{r.Hotel_Name}</span>
                    )}
                  </div>
                </Td>
              ))}
            </tr>

            {/* Preis */}
            <tr>
              <Td className="bg-slate-50 font-bold text-xs text-slate-400 uppercase tracking-wider sticky left-0">
                Preis p.P.
              </Td>
              {selectedTrips.map((r) => {
                const prices = selectedTrips
                  .map((x) => x.Preis_Basis_Euro)
                  .filter((p): p is number => !isAufAnfrage(p));
                const isBest =
                  !isAufAnfrage(r.Preis_Basis_Euro) &&
                  prices.length > 0 &&
                  r.Preis_Basis_Euro === Math.min(...prices);
                return (
                  <Td key={r.Reise_Titel}>
                    <div className={isBest ? "ring-2 ring-emerald-400 ring-offset-1 rounded-lg p-1 inline-block" : ""}>
                      <PriceDisplay price={r.Preis_Basis_Euro} showPerPerson size="sm" />
                    </div>
                  </Td>
                );
              })}
            </tr>

            {/* Preis/Tag */}
            <tr>
              <Td className="bg-slate-50 font-bold text-xs text-slate-400 uppercase tracking-wider sticky left-0">
                Preis / Tag
              </Td>
              {selectedTrips.map((r) => {
                const ppd = calcPreisProTag(r.Preis_Basis_Euro, r.Dauer_Tage);
                const allPpd = selectedTrips
                  .map((x) => calcPreisProTag(x.Preis_Basis_Euro, x.Dauer_Tage))
                  .filter((v): v is number => v !== null);
                const isBest = ppd !== null && allPpd.length > 0 && ppd === Math.min(...allPpd);
                return (
                  <Td key={r.Reise_Titel}>
                    {ppd !== null ? (
                      <span className={isBest ? "font-bold text-emerald-600" : ""}>
                        {formatPrice(ppd)} / Tag
                        {isBest && <span className="ml-1 text-xs">★</span>}
                      </span>
                    ) : (
                      <span className="text-slate-400">k.A.</span>
                    )}
                  </Td>
                );
              })}
            </tr>

            {/* Laender */}
            <tr>
              <Td className="bg-slate-50 font-bold text-xs text-slate-400 uppercase tracking-wider sticky left-0">
                Ziellaender
              </Td>
              {selectedTrips.map((r) => (
                <Td key={r.Reise_Titel}>{r.Ziellaender.join(", ") || "k.A."}</Td>
              ))}
            </tr>

            {/* Aktivitaeten */}
            <tr>
              <Td className="bg-slate-50 font-bold text-xs text-slate-400 uppercase tracking-wider sticky left-0">
                Aktivitaeten
              </Td>
              {selectedTrips.map((r) => (
                <Td key={r.Reise_Titel}>
                  <div className="flex flex-wrap gap-1">
                    {r.Aktivitaeten_Tags.slice(0, 5).map((tag) => (
                      <ActivityBadge
                        key={tag}
                        tag={tag}
                        colorClass={getBadgeColor(tag, allTags)}
                      />
                    ))}
                    {r.Aktivitaeten_Tags.length > 5 && (
                      <span className="text-xs text-slate-400">
                        +{r.Aktivitaeten_Tags.length - 5}
                      </span>
                    )}
                  </div>
                </Td>
              ))}
            </tr>

            {/* Termine */}
            <tr>
              <Td className="bg-slate-50 font-bold text-xs text-slate-400 uppercase tracking-wider sticky left-0">
                Termine
              </Td>
              {selectedTrips.map((r) => (
                <Td key={r.Reise_Titel}>
                  {r.Reisetermine.length > 0
                    ? `${r.Reisetermine.length} Termin${r.Reisetermine.length !== 1 ? "e" : ""}`
                    : <span className="text-slate-400">Auf Anfrage</span>
                  }
                </Td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
