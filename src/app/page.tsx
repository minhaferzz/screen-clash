import Link from "next/link";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getGroup, getMembership } from "@/lib/group";
import { Nav } from "@/components/nav";
import { createGroup } from "./actions";
import { posterUrl } from "@/lib/tmdb-images";
import { buildInviteUrl } from "@/lib/invite";
import { NextNightCard } from "./next-night-card";
import { getMemberStatus } from "@/lib/member-status";
import { MembersCard } from "./members-card";
import { HomeSearch } from "./home-search";
import { needsDataVolume } from "@/lib/upgrade-notice";
import { UpgradeNoticeLine } from "@/components/upgrade-notice";

export default async function Home() {
  const user = await requireUser();
  const membership = await getMembership();

  if (!membership) {
    const group = await getGroup();
    return (
      <main className="mx-auto w-full max-w-md px-4 py-16 text-center sm:px-6 sm:py-24">
        <h1 className="font-display text-5xl tracking-wide text-gold sm:text-6xl">Screen Clash</h1>
        {group ? (
          <>
            <p className="mt-6 text-muted">
              Hi {user.name}! You&apos;re not in <strong>{group.name}</strong> yet. Ask someone in
              the group for the invite link.
            </p>
            <p className="mt-4 text-sm text-muted">
              While you wait,{" "}
              <Link href="/games" className="text-gold hover:underline">
                try the games we pick movies with →
              </Link>
            </p>
          </>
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
        avatarUrl: schema.users.avatarUrl,
        joinedAt: schema.groupMembers.joinedAt,
      })
      .from(schema.groupMembers)
      .innerJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId))
      .where(eq(schema.groupMembers.groupId, group.id))
      .orderBy(asc(sql`lower(${schema.users.name})`), asc(schema.users.id)),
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
  const memberStatus = await getMemberStatus(group.id, group.nominationCap, members);

  return (
    <>
      <Nav membership={membership} />
      {role === "admin" && needsDataVolume() && <UpgradeNoticeLine />}
      <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:space-y-10 sm:px-6 sm:py-10">
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
              Welcome, {user.name}
            </h1>
            <HomeSearch />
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

        <MembersCard
          members={members}
          status={memberStatus}
          youId={user.id}
          inviteUrl={inviteUrl}
        />
      </main>
    </>
  );
}
