"use client";

import {
  RotateCcw,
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
import type { Reisekategorie } from "@/app/types/reise";
import { ALL_REISEKATEGORIEN, REISEKATEGORIE_META } from "@/app/lib/utils";

interface FilterSidebarProps {
  allLaender: string[];
  allAktivitaeten: string[];
  selectedLaender: Set<string>;
  selectedAktivitaeten: Set<string>;
  selectedReisekategorien: Set<Reisekategorie>;
  onToggleLand: (land: string) => void;
  onToggleAktivitaet: (aktivitaet: string) => void;
  onToggleReisekategorie: (kat: Reisekategorie) => void;
  onReset: () => void;
  filteredCount: number;
  totalCount: number;
}

// ---- Lucide icon map per category ----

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

// ---- Generic checkbox list ----

interface CheckboxGroupProps {
  title: string;
  items: string[];
  selected: Set<string>;
  onToggle: (item: string) => void;
}

function CheckboxGroup({ title, items, selected, onToggle }: CheckboxGroupProps) {
  return (
    <section>
      <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">{title}</h3>
      <ul className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
        {items.map((item) => {
          const checked = selected.has(item);
          return (
            <li key={item}>
              <label className="flex items-center gap-2.5 cursor-pointer group select-none">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(item)}
                  className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 accent-indigo-600 shrink-0"
                />
                <span
                  className={`text-sm transition-colors ${
                    checked
                      ? "text-indigo-700 font-semibold"
                      : "text-slate-600 group-hover:text-slate-900"
                  }`}
                >
                  {item}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Left sidebar with three filter groups.
 * Reisekategorie uses colored icon-pill toggle buttons at the top.
 * Laender and Aktivitaeten use standard checkboxes.
 * All groups use OR logic internally; AND logic between groups.
 */
export default function FilterSidebar({
  allLaender,
  allAktivitaeten,
  selectedLaender,
  selectedAktivitaeten,
  selectedReisekategorien,
  onToggleLand,
  onToggleAktivitaet,
  onToggleReisekategorie,
  onReset,
  filteredCount,
  totalCount,
}: FilterSidebarProps) {
  const hasActiveFilters =
    selectedLaender.size > 0 ||
    selectedAktivitaeten.size > 0 ||
    selectedReisekategorien.size > 0;

  return (
    <aside className="w-64 shrink-0 sticky top-[105px] h-[calc(100vh-121px)] overflow-y-auto rounded-2xl">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm">
        {/* Header */}
        <div className="px-5 pt-5 pb-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Filter</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {filteredCount} von {totalCount} Reisen
            </p>
          </div>
          {hasActiveFilters && (
            <button
              onClick={onReset}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"
              title="Alle Filter zuruecksetzen"
            >
              <RotateCcw size={12} />
              Zurueck
            </button>
          )}
        </div>

        {/* Filter groups */}
        <div className="p-5 space-y-6 pb-20">
          {/* ---- Reiseart (icon pill buttons) ---- */}
          <section>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">
              Reiseart
            </h3>
            <div className="flex flex-col gap-1.5">
              {ALL_REISEKATEGORIEN.map((kat) => {
                const active = selectedReisekategorien.has(kat);
                const meta = REISEKATEGORIE_META[kat];
                const Icon = KATEGORIE_ICON[kat];
                return (
                  <button
                    key={kat}
                    onClick={() => onToggleReisekategorie(kat)}
                    className={`flex items-center gap-2.5 w-full px-3 py-2 rounded-xl text-sm font-medium border transition-all text-left ${
                      active
                        ? `${meta.badge} border-current shadow-sm font-semibold`
                        : "bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                    aria-pressed={active}
                  >
                    <Icon
                      size={14}
                      className={active ? meta.iconColor : "text-slate-400"}
                    />
                    {kat}
                    {active && (
                      <span className="ml-auto w-2 h-2 rounded-full bg-current opacity-60" />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <div className="border-t border-slate-100" />

          <CheckboxGroup
            title="Laender"
            items={allLaender}
            selected={selectedLaender}
            onToggle={onToggleLand}
          />

          <div className="border-t border-slate-100" />

          <CheckboxGroup
            title="Aktivitaeten"
            items={allAktivitaeten}
            selected={selectedAktivitaeten}
            onToggle={onToggleAktivitaet}
          />
        </div>
      </div>
    </aside>
  );
}
