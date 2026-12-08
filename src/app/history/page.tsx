import Link from "next/link";
import { requireMember } from "@/lib/group";
import { getNights } from "@/lib/history";
import { nightShort } from "@/lib/night-dates";
import { posterUrl } from "@/lib/tmdb-images";
import { Nav } from "@/components/nav";
import { RatingBadge } from "@/components/rating-badge";
import { SelectorIcon } from "@/components/selector-icon";
import { SELECTORS, isSelectorId } from "@/lib/selectors";

export default async function HistoryPage() {
  const membership = await requireMember();
  const nights = await getNights(membership.group.id, membership.user.id);
  const upcoming = nights.filter((n) => n.status === "scheduled");
  const watched = nights.filter((n) => n.status === "watched");

  // Group the watch log by year.
  const years = new Map<string, typeof watched>();
  for (const n of watched) {
    const y = n.watchDate?.slice(0, 4) ?? "Undated";
    years.set(y, [...(years.get(y) ?? []), n]);
  }

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:space-y-12 sm:px-6 sm:py-10">
        <header>
          <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
            Watch log
          </h1>
          <p className="text-muted">
            {watched.length} movie night{watched.length === 1 ? "" : "s"} so far.
          </p>
        </header>

        {upcoming.map((n) => (
          <Link
            key={n.cycleId}
            href={`/history/${n.cycleId}`}
            className="card flex items-center gap-5 p-4 transition hover:bg-surface-2"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl(n.movie.posterPath, "w185") ?? "/poster-missing.svg"}
              alt=""
              className="aspect-[2/3] w-20 rounded-lg object-cover"
            />
            <div>
              <p className="text-sm uppercase tracking-widest text-gold">Up next</p>
              <p className="font-display text-3xl tracking-wide sm:text-4xl">{n.movie.title}</p>
              <p className="text-sm text-muted">
                {n.watchDate ? formatDate(n.watchDate) : "Date to be decided"}
                {n.pickedBy ? ` · nominated by ${n.pickedBy}` : " · not one of the nominees"}
                {isSelectorId(n.selector) && ` · picked by ${SELECTORS[n.selector].name}`}
              </p>
            </div>
          </Link>
        ))}

        {watched.length === 0 ? (
          <p className="text-muted">
            Nothing watched yet. When the admin marks a movie night as watched, it shows up here.
          </p>
        ) : (
          [...years].map(([year, list]) => (
            <section key={year}>
              <h2 className="font-display text-2xl tracking-wide text-gold sm:text-3xl">{year}</h2>
              <ul className="mt-4 grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4">
                {list.map((n) => (
                  <li key={n.cycleId}>
                    <Link href={`/history/${n.cycleId}`} className="group block">
                      <div className="relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={posterUrl(n.movie.posterPath, "w342") ?? "/poster-missing.svg"}
                          alt=""
                          className="aspect-[2/3] w-full rounded-lg object-cover transition group-hover:scale-[1.03]"
                        />
                        <div className="absolute right-2 top-2">
                          <RatingBadge
                            value={n.avgRating}
                            hidden={!n.youRated && n.ratingCount > 0}
                          />
                        </div>
                      </div>
                      <p className="mt-2 text-xs uppercase tracking-widest text-muted">
                        {nightShort(n.watchDate)}
                      </p>
                      <p className="truncate font-semibold">{n.movie.title}</p>
                      <p className="text-xs text-muted">
                        {n.pickedBy ? `Picked by ${n.pickedBy}` : "Not a nominee"}
                        {!n.youRated && " · you haven't rated it"}
                      </p>
                      {isSelectorId(n.selector) && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                          <SelectorIcon id={n.selector} className="size-3.5 text-gold" />
                          {SELECTORS[n.selector].name}
                        </p>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </main>
    </>
  );
}

function formatDate(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}
