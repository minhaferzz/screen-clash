/** Labels for a movie night, which is named by its date (YYYY-MM-DD) once it has one. */

const parse = (d: string) => new Date(`${d}T12:00:00`);
const thisYear = () => new Date().getFullYear();

/** "Friday, December 12" (plus the year if it isn't this year) · "Next movie night" */
export function nightTitle(date: string | null) {
  if (!date) return "Next movie night";
  const d = parse(date);
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    ...(d.getFullYear() !== thisYear() && { year: "numeric" }),
  });
}

/** "Dec 12, 2026" · "Date TBD" */
export function nightShort(date: string | null) {
  if (!date) return "Date TBD";
  return parse(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** For "Nominate for …" and friends: "Dec 12" · "the next movie night" */
export function nightRef(date: string | null) {
  if (!date) return "the next movie night";
  const d = parse(date);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(d.getFullYear() !== thisYear() && { year: "numeric" }),
  });
}

/** Chart axis: "Dec 12 '26" */
export function nightTick(date: string) {
  const d = parse(date);
  return `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} '${String(d.getFullYear()).slice(2)}`;
}
