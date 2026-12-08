import Form from "next/form";

/**
 * The home page's movie search: type and press Enter to land on the Movies page with
 * that search already showing (it reads ?q=).
 */
export function HomeSearch() {
  return (
    <Form action="/movies" role="search" className="relative w-full sm:w-72">
      <SearchIcon />
      <input
        name="q"
        type="search"
        required
        placeholder="Search movies…"
        aria-label="Search movies"
        className="input w-full pl-9"
      />
    </Form>
  );
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}
