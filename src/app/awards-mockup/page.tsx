/**
 * MOCKUP of awards nights (PLAN.md feature 6). Sends every movie night with its credits so
 * the period picker can rebuild nominee pools in the browser; nominations, ballots and the
 * count are simulated there and never saved. Not linked from the nav.
 */
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireMember } from "@/lib/group";
import { posterUrl, profileUrl } from "@/lib/tmdb-images";
import { Nav } from "@/components/nav";
import { AwardsMockup } from "./awards-mockup";
import type { Credit, Fav, Member, NightRow } from "./pools";

export default async function AwardsMockupPage() {
  const membership = await requireMember();
  const groupId = membership.group.id;

  const nights = (
    (await db.execute(sql`
      select c.id as cycle_id, to_char(c.watch_date, 'YYYY-MM-DD') as date, m.id as movie_id, m.title, m.year,
        m.poster_path,
        (select avg(r.rating)::float from reviews r where r.cycle_id = c.id and r.rating is not null) as avg,
        (select n.user_id from nominations n where n.cycle_id = c.id and n.movie_id = c.winner_movie_id) as picker_id
      from cycles c join movies m on m.id = c.winner_movie_id
      where c.group_id = ${groupId} and c.status = 'watched' and c.watch_date is not null
      order by c.watch_date`)) as unknown as {
      cycle_id: number;
      date: string;
      movie_id: number;
      title: string;
      year: number | null;
      poster_path: string | null;
      avg: number | null;
      picker_id: number | null;
    }[]
  ).map(
    (n): NightRow => ({
      cycleId: n.cycle_id,
      date: n.date,
      movieId: n.movie_id,
      title: n.title,
      year: n.year,
      poster: posterUrl(n.poster_path, "w185"),
      avg: n.avg,
      pickerId: n.picker_id,
    }),
  );

  const ids = [...new Set(nights.map((n) => n.movieId))];
  const credits = ids.length
    ? (
        (await db.execute(sql`
          select mc.movie_id, p.id as person_id, p.name, p.gender, p.profile_path, mc.role, mc.character, mc."order"
          from movie_credits mc join people p on p.id = mc.person_id
          where mc.movie_id in ${sql.raw(`(${ids.join(",")})`)} and (mc.role = 'director' or mc."order" < 10)
          order by mc.movie_id, mc."order"`)) as unknown as {
          movie_id: number;
          person_id: number;
          name: string;
          gender: number;
          profile_path: string | null;
          role: "cast" | "director";
          character: string | null;
          order: number;
        }[]
      ).map(
        (c): Credit => ({
          movieId: c.movie_id,
          personId: c.person_id,
          name: c.name,
          gender: c.gender,
          photo: profileUrl(c.profile_path, "w185"),
          role: c.role,
          character: c.character,
          order: c.order,
        }),
      )
    : [];

  // "Favorite performance" picks from reviews: the strongest signal for acting nominees.
  const favs = (
    (await db.execute(sql`
      select r.cycle_id, r.fav_person_id from reviews r join cycles c on c.id = r.cycle_id
      where c.group_id = ${groupId} and r.fav_person_id is not null`)) as unknown as {
      cycle_id: number;
      fav_person_id: number;
    }[]
  ).map((f): Fav => ({ cycleId: f.cycle_id, personId: f.fav_person_id }));

  const members = (
    (await db.execute(sql`
      select u.id, u.name, u.avatar_url from group_members gm join users u on u.id = gm.user_id
      where gm.group_id = ${groupId} order by u.name`)) as unknown as {
      id: number;
      name: string;
      avatar_url: string | null;
    }[]
  ).map((u): Member => ({ id: u.id, name: u.name, avatarUrl: u.avatar_url }));

  const [{ n: pastEvents }] = (await db.execute(sql`
    select count(*)::int as n from award_events where group_id = ${groupId}`)) as unknown as { n: number }[];

  return (
    <>
      <Nav membership={membership} />
      <AwardsMockup
        groupName={membership.group.name}
        number={pastEvents + 1}
        me={membership.user.id}
        members={members}
        nights={nights}
        credits={credits}
        favs={favs}
      />
    </>
  );
}
