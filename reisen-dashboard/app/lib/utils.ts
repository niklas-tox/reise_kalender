import type { Reise, Reiseart, Reisekategorie } from "@/app/types/reise";

// ---- Date & Price Helpers ----

/**
 * Parses a German date string (DD.MM.YYYY) into a Date object.
 * Returns null when the input is malformed.
 */
export function parseGermanDate(dateStr: string): Date | null {
  const parts = dateStr.split(".");
  if (parts.length !== 3) return null;
  const [day, month, year] = parts.map(Number);
  if (isNaN(day) || isNaN(month) || isNaN(year)) return null;
  return new Date(year, month - 1, day);
}

/**
 * Formats an ISO date string (YYYY-MM-DD) to German locale format (DD.MM.YYYY).
 */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}.${month}.${year}`;
}

/**
 * Returns true when a price should be displayed as "Auf Anfrage" (null or zero).
 */
export function isAufAnfrage(price: number | null): boolean {
  return price === null || price === 0;
}

/**
 * Formats a price number in Euro using German locale.
 * Returns "Auf Anfrage" when price is null or zero.
 */
export function formatPrice(price: number | null): string {
  if (isAufAnfrage(price)) return "Auf Anfrage";
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(price!);
}

/**
 * Calculates the price per day. Returns null when price or duration is missing.
 */
export function calcPreisProTag(price: number | null, dauer: number): number | null {
  if (isAufAnfrage(price) || dauer <= 0) return null;
  return Math.round(price! / dauer);
}

/**
 * Formats an ISO month key (YYYY-MM) to a German month/year label like "Juni 2026".
 */
export function formatMonthYear(yearMonth: string): string {
  const date = new Date(`${yearMonth}-01T00:00:00`);
  return new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" }).format(date);
}

// ---- Badge Color Palette ----

const BADGE_PALETTE: string[] = [
  "bg-blue-100 text-blue-700 border-blue-200",
  "bg-emerald-100 text-emerald-700 border-emerald-200",
  "bg-violet-100 text-violet-700 border-violet-200",
  "bg-orange-100 text-orange-700 border-orange-200",
  "bg-rose-100 text-rose-700 border-rose-200",
  "bg-teal-100 text-teal-700 border-teal-200",
  "bg-amber-100 text-amber-700 border-amber-200",
  "bg-indigo-100 text-indigo-700 border-indigo-200",
  "bg-cyan-100 text-cyan-700 border-cyan-200",
  "bg-lime-100 text-lime-700 border-lime-200",
  "bg-pink-100 text-pink-700 border-pink-200",
  "bg-sky-100 text-sky-700 border-sky-200",
];

/**
 * Returns a consistent Tailwind color class for a given tag based on a stable alphabetical index.
 */
export function getBadgeColor(tag: string, allTags: string[]): string {
  const sorted = [...allTags].sort();
  const index = sorted.indexOf(tag);
  return BADGE_PALETTE[index % BADGE_PALETTE.length];
}

// ---- Unique Value Extraction ----

/**
 * Extracts all unique values from an array of string arrays and returns them sorted.
 */
export function extractUniqueSorted(values: string[][]): string[] {
  const set = new Set<string>();
  values.forEach((arr) => arr.forEach((v) => v && set.add(v)));
  return [...set].sort();
}

// ---- Reiseart Detection ----

/**
 * Derives the travel type from free-text fields (Inklusivleistungen + title + catalogue text).
 * Priority order: Kreuzfahrt > Flugreise > Bahnreise > Busreise > Unbekannt.
 */
export function detectReiseart(reise: Reise): Reiseart {
  const combined = [
    reise.Reise_Titel,
    ...reise.Inklusivleistungen,
    reise.Original_Katalog_Text.slice(0, 400),
  ]
    .join(" ")
    .toLowerCase();

  if (combined.includes("kreuzfahrt") || combined.includes("schiffsreise")) {
    return "Kreuzfahrt";
  }
  if (combined.includes("flug") || combined.includes("flugreise")) {
    return "Flugreise";
  }
  if (
    combined.includes("bahnticket") ||
    combined.includes("bahnreise") ||
    combined.includes("zugreise") ||
    combined.includes("bus-/zugreise")
  ) {
    return "Bahnreise";
  }
  if (
    combined.includes("reisebus") ||
    combined.includes("busreise") ||
    combined.includes("busfahrt") ||
    combined.includes("bus-/schiffsreise")
  ) {
    return "Busreise";
  }
  return "Unbekannt";
}

export const ALL_REISEARTEN: Reiseart[] = [
  "Busreise",
  "Flugreise",
  "Kreuzfahrt",
  "Bahnreise",
  "Unbekannt",
];

// ---- Reisekategorie Detection (semantic product categories) ----

/** Ordered list matching the user-defined filter categories. */
export const ALL_REISEKATEGORIEN: Reisekategorie[] = [
  "Städtereisen",
  "Rund- & Studienreisen",
  "Flusskreuzfahrten",
  "Urlaubsreisen",
  "Aktivreisen",
  "Flugreisen",
  "Winterreisen",
  "Busreisen",
  "Sonstiges",
];

interface ReisekategorieMeta {
  /** Tailwind classes for the colored badge (bg + text + border). */
  badge: string;
  /** Solid foreground color for the lucide icon. */
  iconColor: string;
}

export const REISEKATEGORIE_META: Record<Reisekategorie, ReisekategorieMeta> = {
  "Städtereisen":         { badge: "bg-indigo-100 text-indigo-700 border-indigo-200",   iconColor: "text-indigo-500"  },
  "Rund- & Studienreisen":{ badge: "bg-violet-100 text-violet-700 border-violet-200",   iconColor: "text-violet-500"  },
  "Flusskreuzfahrten":    { badge: "bg-blue-100   text-blue-700   border-blue-200",     iconColor: "text-blue-500"    },
  "Urlaubsreisen":        { badge: "bg-amber-100  text-amber-700  border-amber-200",    iconColor: "text-amber-500"   },
  "Aktivreisen":          { badge: "bg-emerald-100 text-emerald-700 border-emerald-200",iconColor: "text-emerald-500" },
  "Flugreisen":           { badge: "bg-sky-100    text-sky-700    border-sky-200",      iconColor: "text-sky-500"     },
  "Winterreisen":         { badge: "bg-cyan-100   text-cyan-700   border-cyan-200",     iconColor: "text-cyan-500"    },
  "Busreisen":            { badge: "bg-orange-100 text-orange-700 border-orange-200",   iconColor: "text-orange-500"  },
  "Sonstiges":            { badge: "bg-slate-100  text-slate-600  border-slate-200",    iconColor: "text-slate-400"   },
};

/**
 * Detects the semantic product category of a trip by analysing title,
 * activity tags, inclusions and catalogue text.
 *
 * Priority order:
 * Flusskreuzfahrten > Aktivreisen > Winterreisen > Städtereisen (keyword)
 * > Rund- & Studienreisen (keyword) > Städtereisen (tag+duration)
 * > Flugreisen > Busreisen > Rund- & Studienreisen (tag fallback)
 * > Urlaubsreisen > Sonstiges
 */
export function detectReisekategorie(reise: Reise): Reisekategorie {
  const combined = [
    reise.Reise_Titel,
    ...reise.Aktivitaeten_Tags,
    ...reise.Inklusivleistungen,
    reise.Original_Katalog_Text.slice(0, 500),
    reise.Katalog,
  ]
    .join(" ")
    .toLowerCase();

  const tagsLower = reise.Aktivitaeten_Tags.map((t) => t.toLowerCase());
  const dauer = reise.Dauer_Tage || 7;

  const includes = (...words: string[]) => words.some((w) => combined.includes(w));

  // 1. Flusskreuzfahrten
  const riverWords = ["donau", "rhein", "mosel", "elbe", "nil", "weser", "seine", "loire", "saone", "fluss", "flüsse"];
  if (includes("kreuzfahrt", "schiffsreise") && riverWords.some((w) => combined.includes(w))) {
    return "Flusskreuzfahrten";
  }

  // 2. Aktivreisen
  if (includes("wanderreise", "radreise", "trekking", "aktivreise", "wandertour", "fahrradreise", "radtour")) {
    return "Aktivreisen";
  }

  // 3. Winterreisen
  const winterKeywords = ["advent", "weihnacht", "silvester", "winterreise", "weihnachtsmarkt", "winterzauber"];
  if (
    winterKeywords.some((w) => combined.includes(w)) ||
    (combined.includes("winter") && includes("ski", "schnee", "schlittenfahrt"))
  ) {
    return "Winterreisen";
  }

  // 4. Städtereisen (explicit keyword in title/text)
  if (includes("städtereise", "stadtreise", "staedte", "city break", "städtetrip", "kurzstadtreise")) {
    return "Städtereisen";
  }

  // 5. Rund- & Studienreisen (keyword-based)
  if (includes("rundreise", "studienreise", "rund- und", "rund- &", "entdeckungstour", "erlebnisreise", "erlebnistour", "kulturreise", "kulturtour")) {
    return "Rund- & Studienreisen";
  }

  // 6. Städtereisen (short trips with city-activity tags)
  const cityTags = ["stadtführung", "stadtbesichtigung", "stadtrundfahrt", "stadtrundgang"];
  const hasCityActivity = cityTags.some((t) => tagsLower.includes(t));
  if (hasCityActivity && dauer <= 5) {
    return "Städtereisen";
  }

  // 7. Flugreisen
  if (combined.includes("flug") && !combined.includes("flusskreuzfahrt")) {
    return "Flugreisen";
  }

  // 8. Busreisen
  if (includes("reisebus", "busreise", "fahrt im modernen reisebus", "busfahrt")) {
    return "Busreisen";
  }

  // 9. Longer trips with city activities → Rund- & Studienreisen
  if (hasCityActivity) {
    return "Rund- & Studienreisen";
  }

  // 10. Urlaubsreisen
  if (includes("urlaubsreise", "urlaubsparadies", "erholungsreise", "urlaubsfreude", "urlaub", "strandurlaub", "badeurlaub")) {
    return "Urlaubsreisen";
  }

  return "Sonstiges";
}
