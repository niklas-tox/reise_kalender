import { useMemo } from "react";
import {
  CalendarDays, Clock, MapPin, SearchX, Scale, Check,
  Building2, Map as MapIcon, Ship, Umbrella, Activity, Plane, Snowflake, Bus, HelpCircle,
} from "lucide-react";
import type { Reise, Reisetermin, Reisekategorie } from "@/app/types/reise";
import PriceDisplay from "@/app/components/PriceDisplay";
import { formatDate, formatMonthYear, detectReisekategorie, REISEKATEGORIE_META } from "@/app/lib/utils";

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

interface KalenderEintrag {
  reise: Reise;
  termin: Reisetermin;
}

interface KalenderGruppe {
  monthKey: string;
  label: string;
  eintraege: KalenderEintrag[];
}

interface KalenderAnsichtProps {
  reisen: Reise[];
  onSelect: (reise: Reise) => void;
  onToggleComparison: (reise: Reise) => void;
  isInComparison: (reise: Reise) => boolean;
}

function buildKalenderGruppen(reisen: Reise[]): KalenderGruppe[] {
  const flat: KalenderEintrag[] = [];
  reisen.forEach((reise) => {
    reise.Reisetermine.forEach((termin) => {
      flat.push({ reise, termin });
    });
  });

  flat.sort((a, b) => a.termin.start.localeCompare(b.termin.start));

  const grouped = new Map<string, KalenderEintrag[]>();
  flat.forEach((entry) => {
    const monthKey = entry.termin.start.slice(0, 7);
    if (!grouped.has(monthKey)) grouped.set(monthKey, []);
    grouped.get(monthKey)!.push(entry);
  });

  return [...grouped.entries()].map(([monthKey, eintraege]) => ({
    monthKey,
    label: formatMonthYear(monthKey),
    eintraege,
  }));
}

interface KalenderZeileProps {
  eintrag: KalenderEintrag;
  onSelect: (reise: Reise) => void;
  onToggleComparison: (reise: Reise) => void;
  inComparison: boolean;
}

function KalenderZeile({ eintrag, onSelect, onToggleComparison, inComparison }: KalenderZeileProps) {
  const { reise, termin } = eintrag;
  const kategorie = detectReisekategorie(reise);
  const meta = REISEKATEGORIE_META[kategorie];
  const Icon = KATEGORIE_ICON[kategorie];

  return (
    <div className="group flex items-center gap-3 px-4 py-3 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/40 transition-all duration-150">
      {/* Date */}
      <div
        className="flex items-center gap-2 shrink-0 w-44 cursor-pointer"
        onClick={() => onSelect(reise)}
      >
        <CalendarDays size={14} className="text-indigo-400 shrink-0" />
        <span className="text-sm font-semibold text-slate-700 tabular-nums">
          {formatDate(termin.start)}
        </span>
        <span className="text-slate-300 text-xs">–</span>
        <span className="text-xs text-slate-500 tabular-nums">{formatDate(termin.ende)}</span>
      </div>

      {/* Title + meta */}
      <div
        className="flex-1 min-w-0 cursor-pointer"
        onClick={() => onSelect(reise)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && onSelect(reise)}
        aria-label={`${reise.Reise_Titel} ab ${formatDate(termin.start)}`}
      >
        <p className="text-sm font-semibold text-slate-800 line-clamp-1 group-hover:text-indigo-700 transition-colors">
          {reise.Reise_Titel}
        </p>
        <div className="flex items-center gap-3 mt-0.5">
          <span className={`inline-flex items-center gap-1 text-xs font-medium px-1.5 py-0.5 rounded-md border ${meta.badge}`}>
            <Icon size={10} className={meta.iconColor} />
            {kategorie}
          </span>
          {reise.Ziellaender.length > 0 && (
            <span className="flex items-center gap-1 text-xs text-slate-400">
              <MapPin size={11} />
              {reise.Ziellaender.join(", ")}
            </span>
          )}
          <span className="flex items-center gap-1 text-xs text-slate-400">
            <Clock size={11} />
            {reise.Dauer_Tage} Tage
          </span>
        </div>
      </div>

      {/* Price */}
      <div className="shrink-0" onClick={() => onSelect(reise)}>
        <PriceDisplay price={reise.Preis_Basis_Euro} showPerPerson size="sm" />
      </div>

      {/* Compare button */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onToggleComparison(reise);
        }}
        className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
          inComparison
            ? "bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700"
            : "bg-white text-slate-500 border-slate-300 hover:border-indigo-400 hover:text-indigo-600"
        }`}
        aria-label={inComparison ? "Aus Vergleich entfernen" : "Zum Vergleich hinzufuegen"}
      >
        {inComparison ? <Check size={12} /> : <Scale size={12} />}
      </button>
    </div>
  );
}

/**
 * Calendar view that explodes travel offers by departure date,
 * sorts chronologically and groups by month/year.
 * Trips without Reisetermine are excluded and counted separately.
 */
export default function KalenderAnsicht({
  reisen,
  onSelect,
  onToggleComparison,
  isInComparison,
}: KalenderAnsichtProps) {
  const gruppen = useMemo(() => buildKalenderGruppen(reisen), [reisen]);

  const ohneTermin = useMemo(
    () => reisen.filter((r) => r.Reisetermine.length === 0).length,
    [reisen]
  );

  if (gruppen.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center gap-4">
        <SearchX size={56} className="text-slate-200" />
        <div>
          <p className="text-lg font-semibold text-slate-400">
            Keine Abfahrtstermine vorhanden
          </p>
          <p className="text-sm text-slate-400 mt-1">
            Die gefilterten Reisen haben keine hinterlegten Termine.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {ohneTermin > 0 && (
        <p className="text-xs text-slate-400 italic">
          {ohneTermin} Reise{ohneTermin !== 1 ? "n" : ""} ohne Termin werden in dieser Ansicht nicht angezeigt.
        </p>
      )}

      {gruppen.map((gruppe) => (
        <section key={gruppe.monthKey}>
          <div className="flex items-center gap-3 mb-3">
            <h2 className="text-base font-extrabold text-slate-800 capitalize">
              {gruppe.label}
            </h2>
            <span className="text-xs font-semibold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
              {gruppe.eintraege.length} Abfahrt{gruppe.eintraege.length !== 1 ? "en" : ""}
            </span>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          <div className="space-y-2">
            {gruppe.eintraege.map((eintrag, i) => (
              <KalenderZeile
                key={`${eintrag.reise.Reise_Titel}-${eintrag.termin.start}-${i}`}
                eintrag={eintrag}
                onSelect={onSelect}
                onToggleComparison={onToggleComparison}
                inComparison={isInComparison(eintrag.reise)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
