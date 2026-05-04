import {
  MapPin,
  Clock,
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
  HelpCircle,
} from "lucide-react";
import type { Reise, Reisekategorie } from "@/app/types/reise";
import StarRating from "@/app/components/StarRating";
import ActivityBadge from "@/app/components/ActivityBadge";
import PriceDisplay from "@/app/components/PriceDisplay";
import { getBadgeColor, detectReisekategorie, REISEKATEGORIE_META } from "@/app/lib/utils";

interface ReiseCardProps {
  reise: Reise;
  allTags: string[];
  onClick: (reise: Reise) => void;
  onToggleComparison: (reise: Reise) => void;
  isInComparison: boolean;
}

const VISIBLE_BADGE_COUNT = 3;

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

/**
 * Card component displaying a summary of a single travel offer.
 * Features a prominent color-coded Reisekategorie badge at the top.
 * Card click opens the detail modal; comparison button is independent.
 */
export default function ReiseCard({
  reise,
  allTags,
  onClick,
  onToggleComparison,
  isInComparison,
}: ReiseCardProps) {
  const visibleTags = reise.Aktivitaeten_Tags.slice(0, VISIBLE_BADGE_COUNT);
  const remainingCount = reise.Aktivitaeten_Tags.length - VISIBLE_BADGE_COUNT;
  const kategorie = detectReisekategorie(reise);
  const meta = REISEKATEGORIE_META[kategorie];
  const Icon = KATEGORIE_ICON[kategorie];

  return (
    <article
      onClick={() => onClick(reise)}
      className="group bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md hover:border-indigo-300 transition-all duration-200 cursor-pointer overflow-hidden flex flex-col"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onClick(reise)}
      aria-label={`Reise: ${reise.Reise_Titel}`}
    >
      {/* Top accent band – color-coded per Reisekategorie */}
      <div
        className={`h-1.5 w-full ${
          kategorie === "Städtereisen"          ? "bg-indigo-400" :
          kategorie === "Rund- & Studienreisen" ? "bg-violet-400" :
          kategorie === "Flusskreuzfahrten"     ? "bg-blue-400"   :
          kategorie === "Urlaubsreisen"         ? "bg-amber-400"  :
          kategorie === "Aktivreisen"           ? "bg-emerald-400":
          kategorie === "Flugreisen"            ? "bg-sky-400"    :
          kategorie === "Winterreisen"          ? "bg-cyan-400"   :
          kategorie === "Busreisen"             ? "bg-orange-400" :
                                                  "bg-slate-300"
        } group-hover:opacity-80 transition-opacity`}
      />

      <div className="p-5 flex flex-col gap-3 flex-1">
        {/* Category badge (prominent) + star rating */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${meta.badge}`}
          >
            <Icon size={12} className={meta.iconColor} />
            {kategorie}
          </span>
          <StarRating value={reise.Hotel_Sterne} size="sm" />
        </div>

        {/* Title + country */}
        <div className="min-w-0">
          <h3 className="font-bold text-slate-900 text-sm leading-snug line-clamp-2 group-hover:text-indigo-700 transition-colors">
            {reise.Reise_Titel}
          </h3>
          {reise.Ziellaender.length > 0 && (
            <div className="flex items-center gap-1 mt-1.5">
              <MapPin size={12} className="text-slate-400 shrink-0" />
              <span className="text-xs text-slate-500 truncate">
                {reise.Ziellaender.join(", ")}
              </span>
            </div>
          )}
        </div>

        {/* Duration + termine */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <Clock size={13} className="text-slate-400" />
            <span className="text-xs text-slate-500 font-medium">{reise.Dauer_Tage} Tage</span>
          </div>
          {reise.Reisetermine.length > 0 && (
            <span className="text-xs text-slate-400">
              {reise.Reisetermine.length} Termin{reise.Reisetermine.length !== 1 ? "e" : ""}
            </span>
          )}
        </div>

        {/* Price */}
        <div>
          <PriceDisplay price={reise.Preis_Basis_Euro} showPerPerson size="md" />
        </div>

        {/* Activity badges */}
        {reise.Aktivitaeten_Tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-auto">
            {visibleTags.map((tag) => (
              <ActivityBadge
                key={tag}
                tag={tag}
                colorClass={getBadgeColor(tag, allTags)}
              />
            ))}
            {remainingCount > 0 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-500 border border-slate-200">
                +{remainingCount}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Footer: details + comparison toggle */}
      <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
        <span className="text-xs text-slate-400 group-hover:text-indigo-500 transition-colors font-medium">
          Details ansehen &rarr;
        </span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleComparison(reise);
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all border ${
            isInComparison
              ? "bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700"
              : "bg-white text-slate-600 border-slate-300 hover:border-indigo-400 hover:text-indigo-600"
          }`}
          aria-label={isInComparison ? "Aus Vergleich entfernen" : "Zum Vergleich hinzufuegen"}
        >
          {isInComparison ? <Check size={12} /> : <Scale size={12} />}
          {isInComparison ? "In Werkbank" : "Vergleichen"}
        </button>
      </div>
    </article>
  );
}
