import { Star } from "lucide-react";

interface StarRatingProps {
  value: number | null;
  size?: "sm" | "md";
}

/**
 * Renders a 1-5 star rating using lucide Star icons.
 * Filled stars represent the rating; empty stars fill the rest.
 */
export default function StarRating({ value, size = "sm" }: StarRatingProps) {
  const count = value ?? 0;
  const iconSize = size === "sm" ? 14 : 16;

  if (count === 0) {
    return <span className="text-xs text-gray-400">k.A.</span>;
  }

  return (
    <span className="flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          size={iconSize}
          className={i < count ? "text-amber-400 fill-amber-400" : "text-gray-200 fill-gray-200"}
          strokeWidth={1}
        />
      ))}
    </span>
  );
}
