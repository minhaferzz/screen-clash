import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import { posterUrl } from "@/lib/tmdb-images";
import { withdrawNomination } from "./actions";

type MyNominee = {
  nominationId: number;
  movieId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
};

/** Your own nominations this round, each opening its movie page, with its Withdraw button. */
export function MyNominations({ nominees }: { nominees: MyNominee[] }) {
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {nominees.map((n) => (
        <li
          key={n.nominationId}
          className="flex min-w-0 items-center gap-3 rounded-lg bg-surface-2 p-2 pr-3"
        >
          <Link
            href={`/movies/${n.movieId}`}
            className="group flex min-w-0 flex-1 items-center gap-3"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl(n.posterPath, "w185") ?? "/poster-missing.svg"}
              alt=""
              className="aspect-[2/3] w-10 shrink-0 rounded object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold group-hover:underline" title={n.title}>
                {n.title}
              </p>
              <p className="text-xs text-muted">{n.year}</p>
            </div>
          </Link>
          <ActionButton
            action={withdrawNomination.bind(null, n.nominationId)}
            confirm={`Withdraw ${n.title}?`}
            className="btn-secondary shrink-0 px-3 py-1 text-xs"
          >
            Withdraw
          </ActionButton>
        </li>
      ))}
    </ul>
  );
}
