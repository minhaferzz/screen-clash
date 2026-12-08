const SIZES = {
  xs: "size-5 text-[0.55rem]",
  sm: "size-7 text-[0.7rem]",
  md: "size-9 text-xs",
  lg: "size-20 text-2xl",
} as const;

export type AvatarSize = keyof typeof SIZES;

/**
 * A member's face: their photo if they've added one, otherwise their initials on a color
 * that's theirs (picked from their id, so it never changes and neighbors differ).
 */
export function Avatar({
  userId,
  name,
  url,
  size = "sm",
  className = "",
}: {
  userId: number;
  name: string;
  url: string | null | undefined;
  size?: AvatarSize;
  className?: string;
}) {
  const box = `${SIZES[size]} shrink-0 rounded-full ${className}`;
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" loading="lazy" className={`${box} bg-surface-2 object-cover`} />;
  }
  return (
    <span
      aria-hidden
      className={`${box} inline-flex select-none items-center justify-center font-semibold`}
      style={{ backgroundColor: colorFor(userId), color: "#f4f1fa" }}
    >
      {initialsOf(name)}
    </span>
  );
}

/** "Alex Rivera" → "AR", "minty" → "M". */
export function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = [...words[0]][0];
  const last = words.length > 1 ? [...words[words.length - 1]][0] : "";
  return (first + last).toUpperCase();
}

/** Golden-angle hues spread neighbors apart; low lightness keeps white text readable. */
function colorFor(userId: number) {
  return `hsl(${Math.round((userId * 137.508) % 360)} 38% 34%)`;
}
