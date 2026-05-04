import { Calendar } from "lucide-react";
import type { Reisetermin } from "@/app/types/reise";
import { formatDate } from "@/app/lib/utils";

interface TerminBadgeProps {
  termin: Reisetermin;
}

/**
 * Displays a single travel date range as a small calendar badge.
 */
export default function TerminBadge({ termin }: TerminBadgeProps) {
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 font-medium whitespace-nowrap">
      <Calendar size={12} className="text-slate-400 shrink-0" />
      {formatDate(termin.start)} &ndash; {formatDate(termin.ende)}
    </span>
  );
}
