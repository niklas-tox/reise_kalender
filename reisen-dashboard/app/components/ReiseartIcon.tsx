import { Bus, Plane, Train, Ship, HelpCircle, type LucideProps } from "lucide-react";
import type { Reiseart } from "@/app/types/reise";

interface ReiseartIconProps extends LucideProps {
  reiseart: Reiseart;
}

const ICON_MAP: Record<Reiseart, React.ComponentType<LucideProps>> = {
  Busreise: Bus,
  Flugreise: Plane,
  Bahnreise: Train,
  Kreuzfahrt: Ship,
  Unbekannt: HelpCircle,
};

const COLOR_MAP: Record<Reiseart, string> = {
  Busreise: "text-amber-500",
  Flugreise: "text-sky-500",
  Bahnreise: "text-emerald-500",
  Kreuzfahrt: "text-blue-500",
  Unbekannt: "text-slate-400",
};

/**
 * Renders a lucide icon representing the detected travel type.
 * The color is consistent per type across the entire app.
 */
export default function ReiseartIcon({
  reiseart,
  size = 14,
  className = "",
  ...rest
}: ReiseartIconProps) {
  const Icon = ICON_MAP[reiseart];
  const colorClass = COLOR_MAP[reiseart];
  return <Icon size={size} className={`${colorClass} ${className}`} {...rest} />;
}
