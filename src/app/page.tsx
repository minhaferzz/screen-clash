import Link from "next/link";
import { headers } from "next/headers";
import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getGroup, getMembership } from "@/lib/group";
import { Nav } from "@/components/nav";
import { createGroup } from "./actions";
import { posterUrl } from "@/lib/tmdb-images";
import { NextNightCard } from "./next-night-card";
import { SettingsCard } from "./settings/settings-card";

export default async function Home() {
  const user = await requireUser();
  const membership = await getMembership();

  if (!membership) {
    const group = await getGroup();
    return (
      <main className="mx-auto w-full max-w-md px-4 py-16 text-center sm:px-6 sm:py-24">
        <h1 className="font-display text-5xl tracking-wide text-gold sm:text-6xl">Movie Night</h1>
        {group ? (
          <p className="mt-6 text-muted">
            Hi {user.name}! You&apos;re not in <strong>{group.name}</strong> yet. Ask someone in the
            group for the invite link.
          </p>
        ) : (
          <form action={createGroup} className="mt-10 space-y-3 text-left">
            <p className="text-muted">No group yet. You&apos;ll be its admin.</p>
            <input name="name" required placeholder="Group name" className="input w-full" />
            <button className="btn-primary w-full">Create group</button>
          </form>
        )}
      </main>
    );
  }

  const { group, role } = membership;
  const [members, recent, inviteUrl] = await Promise.all([
    db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        role: schema.groupMembers.role,
      })
      .from(schema.groupMembers)
      .innerJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId))
      .where(eq(schema.groupMembers.groupId, group.id))
      .orderBy(asc(schema.groupMembers.joinedAt)),
    db
      .select({
        id: schema.movies.id,
        title: schema.movies.title,
        posterPath: schema.movies.posterPath,
      })
      .from(schema.libraryItems)
      .innerJoin(schema.movies, eq(schema.movies.id, schema.libraryItems.movieId))
      .where(eq(schema.libraryItems.groupId, group.id))
      .orderBy(desc(schema.libraryItems.addedAt))
      .limit(6),
    role === "admin" ? buildInviteUrl(group.inviteCode) : null,
  ]);

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:space-y-10 sm:px-6 sm:py-10">
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
              Welcome, {user.name}
            </h1>
            <Link href="/movies" className="btn-ghost">
              Search movies
            </Link>
          </div>
          <NextNightCard membership={membership} />
        </section>

        {recent.length > 0 && (
          <section>
            <h2 className="font-display text-2xl tracking-wide text-gold">
              Recently added to the library
            </h2>
            <div className="mt-3 grid grid-cols-3 gap-4 sm:grid-cols-6">
              {recent.map((m) => (
                <Link key={m.id} href={`/movies/${m.id}`} className="group">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={posterUrl(m.posterPath, "w342") ?? "/poster-missing.svg"}
                    alt={m.title}
                    className="aspect-[2/3] w-full rounded-lg object-cover transition group-hover:scale-105"
                  />
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* grid-cols-1 + min-w-0: without them the column grows to fit the inputs' default
            width and the page scrolls sideways on narrow phones. */}
        <section className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
          <div className="card min-w-0 p-5">
            <h2 className="font-display text-2xl tracking-wide text-gold">
              Members ({members.length})
            </h2>
            <ul className="mt-3 space-y-1">
              {members.map((m) => (
                <li key={m.id} className="flex justify-between text-sm">
                  <span>{m.name}</span>
                  <span className="text-muted">{m.role === "admin" ? "admin" : ""}</span>
                </li>
              ))}
            </ul>
          </div>

          <SettingsCard
            userName={user.name}
            admin={role === "admin"}
            group={group}
            inviteUrl={inviteUrl}
          />
        </section>
      </main>
    </>
  );
}

async function buildInviteUrl(code: string) {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  if (base) return `${base}/join/${code}`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}/join/${code}`;
}
