interface ActivityBadgeProps {
  tag: string;
  colorClass: string;
}

/**
 * Small colored badge for an activity tag.
 * The colorClass string must contain Tailwind bg/text/border classes.
 */
export default function ActivityBadge({ tag, colorClass }: ActivityBadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${colorClass}`}
    >
      {tag}
    </span>
  );
}
