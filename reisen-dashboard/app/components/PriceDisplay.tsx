import { isAufAnfrage, formatPrice } from "@/app/lib/utils";

type PriceSize = "sm" | "md" | "lg";

interface PriceDisplayProps {
  price: number | null;
  /** Show "p.P." suffix when a real price is displayed. */
  showPerPerson?: boolean;
  size?: PriceSize;
}

const SIZE_CLASSES: Record<PriceSize, { price: string; badge: string; suffix: string }> = {
  sm: { price: "text-base font-extrabold", badge: "text-xs px-2 py-0.5", suffix: "text-xs" },
  md: { price: "text-lg font-extrabold", badge: "text-xs px-2.5 py-1", suffix: "text-xs" },
  lg: { price: "text-xl font-extrabold", badge: "text-sm px-3 py-1", suffix: "text-sm" },
};

/**
 * Consistent price display used across cards, calendar rows and the modal header.
 * Renders a styled "Auf Anfrage" badge for null/zero prices, otherwise the formatted euro amount.
 */
export default function PriceDisplay({
  price,
  showPerPerson = false,
  size = "md",
}: PriceDisplayProps) {
  const cls = SIZE_CLASSES[size];

  if (isAufAnfrage(price)) {
    return (
      <span
        className={`inline-flex items-center rounded-full font-semibold bg-slate-100 text-slate-500 border border-slate-200 ${cls.badge}`}
      >
        Auf Anfrage
      </span>
    );
  }

  return (
    <span className="inline-flex items-baseline gap-1">
      <span className={`text-indigo-700 ${cls.price}`}>{formatPrice(price)}</span>
      {showPerPerson && <span className={`text-slate-400 ${cls.suffix}`}>p.P.</span>}
    </span>
  );
}
