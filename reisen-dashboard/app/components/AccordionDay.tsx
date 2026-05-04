"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ReiseverlaufTag } from "@/app/types/reise";

interface AccordionDayProps {
  day: ReiseverlaufTag;
}

/**
 * Collapsible accordion item for a single day in the travel itinerary.
 * Shows "Tag N: Titel" as header; expands to show the full description.
 */
export default function AccordionDay({ day }: AccordionDayProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left bg-white hover:bg-slate-50 transition-colors"
        aria-expanded={open}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold">
            {day.Tag}
          </span>
          <span className="text-sm font-semibold text-slate-800 truncate">{day.Titel}</span>
        </div>
        <ChevronDown
          size={16}
          className={`shrink-0 text-slate-400 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="px-4 pb-4 pt-2 bg-slate-50 border-t border-slate-200">
          <p className="text-sm text-slate-600 leading-relaxed">{day.Beschreibung}</p>
        </div>
      )}
    </div>
  );
}
