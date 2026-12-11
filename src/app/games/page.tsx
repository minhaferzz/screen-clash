import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getMembership } from "@/lib/group";
import { isSelectorId } from "@/lib/selectors";
import { Nav } from "@/components/nav";
import { GamesShowcase } from "./games-showcase";

export const metadata: Metadata = { title: "Try the games · Screen Clash" };

/**
 * Every way a round can pick its movie, playable with sample nominees before the real
 * night. Nothing here is saved or touches the group's round.
 */
export default async function GamesPage({ searchParams }: PageProps<"/games">) {
  const user = await getCurrentUser();
  const membership = user ? await getMembership() : null;
  const { game } = await searchParams;

  return (
    <>
      {membership ? (
        <Nav membership={membership} />
      ) : (
        <header className="border-b border-border">
          <div className="mx-auto max-w-5xl px-4 py-3 sm:px-6">
            <Link href="/" className="font-display text-2xl tracking-wide text-gold">
              🎬 Screen Clash
            </Link>
          </div>
        </header>
      )}
      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
          Try the games
        </h1>
        <p className="mt-2 max-w-2xl text-muted">
          Every way we can pick a movie, with a sample lineup to play with. Spin, race and vote as
          much as you like: these are practice rounds, nothing is saved, and the real night
          isn&apos;t touched.
        </p>
        <GamesShowcase initial={isSelectorId(game) ? game : "wheel"} />
      </main>
    </>
  );
}
