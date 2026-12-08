/** Group average on a poster: a gold score, "?" while it's hidden from you, or nothing. */
export function RatingBadge({ value, hidden }: { value: number | null; hidden?: boolean }) {
  if (hidden) {
    return (
      <span
        title="Rate it to see the group's score"
        className="rounded-md bg-black/80 px-2 py-1 font-display text-lg leading-none text-muted"
      >
        ?
      </span>
    );
  }
  if (value === null) return null;
  return (
    <span className="rounded-md bg-black/80 px-2 py-1 font-display text-lg leading-none text-gold">
      {value.toFixed(1)}
    </span>
  );
}
