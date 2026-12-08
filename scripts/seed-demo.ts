/**
 * Fill a *separate* demo database with a believable group history: members, two years of
 * movie nights with nominations, spins, attendance and reviews, plus an open round.
 *
 *   npm run seed:demo                       # uses movienight_demo next to DATABASE_URL
 *   DEMO_DATABASE_URL=postgres://… npm run seed:demo
 *
 * Creates the database if needed, applies migrations, and refuses to touch a database
 * whose name doesn't contain "demo" or that already has a group in it.
 * Needs TMDB_API_KEY (read from .env) for posters, cast and genres.
 */
import postgres from "postgres";

const base = process.env.DEMO_DATABASE_URL ?? process.env.DATABASE_URL;
if (!base) throw new Error("Set DATABASE_URL (or DEMO_DATABASE_URL)");
const target = new URL(base);
if (!process.env.DEMO_DATABASE_URL) target.pathname = "/movienight_demo";
const dbName = target.pathname.slice(1);
if (!dbName.includes("demo")) {
  throw new Error(`Refusing to seed "${dbName}": the demo database's name must contain "demo"`);
}

// Seeded RNG so every run tells the same story.
let seed = 20240101;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 2 ** 32;
  return seed / 2 ** 32;
};
const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
const shuffle = <T>(xs: T[]) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const MEMBERS = [
  { name: "Alex Rivera", email: "alex@demo.test", bias: 0, admin: true },
  { name: "Blair Okafor", email: "blair@demo.test", bias: -1.6 },
  { name: "Casey Lin", email: "casey@demo.test", bias: 0.4 },
  { name: "Devon Park", email: "devon@demo.test", bias: 1.3 },
  { name: "Emery Shah", email: "emery@demo.test", bias: -0.3, contrarian: true },
  { name: "Frankie Moss", email: "frankie@demo.test", bias: 0.7 },
];

// Crowd-pleasers, classics and a few divisive ones (TMDB ids).
const TMDB_IDS = [
  603, 680, 155, 27205, 120, 105, 18, 62, 348, 694, 78, 496243, 545611, 438631, 157336, 11, 85, 862,
  129, 597, 9806, 115, 329, 550, 274, 807, 1891, 13, 238, 122, 98, 424, 769, 489, 14,
];

const NOTES = [
  "Held up way better than I remembered.",
  "The second half drags, but that ending.",
  "Gorgeous to look at. Story was thin.",
  "Snacks were the real star tonight.",
  "I get why people love it. I don't, but I get it.",
  "Instant top ten for me.",
  "The score carried the whole thing.",
  "Too long by at least 30 minutes.",
  "Rewatch material. Caught so much more this time.",
  "Fell asleep for a bit, no regrets.",
  "Best ensemble we've had in months.",
  "Not my thing, but the practical effects are unreal.",
];
const OVERRIDES = [
  "Nobody was in the mood for a three-hour epic",
  "It's on a big screen this week, had to",
  "Birthday pick",
];
const VARIANTS = ["burn", "shatter", "rejected", "projector", "trapdoor"];

async function main() {
  // 1. Create the database if it doesn't exist yet.
  const admin = new URL(target);
  admin.pathname = "/postgres";
  const adminSql = postgres(admin.toString(), { max: 1, onnotice: () => {} });
  const [exists] = await adminSql`select 1 from pg_database where datname = ${dbName}`;
  if (!exists) {
    await adminSql.unsafe(`create database "${dbName.replace(/"/g, "")}"`);
    console.log(`created database ${dbName}`);
  }
  await adminSql.end();

  // 2. Migrate, then load the app's own modules against the demo database.
  process.env.DATABASE_URL = target.toString();
  const { runMigrations } = await import("../src/db/migrate");
  await runMigrations();
  const { db, schema } = await import("../src/db");
  const { cacheMovie } = await import("../src/lib/movies");
  const { eq, asc, and, lt } = await import("drizzle-orm");

  const existing = await db.select({ id: schema.groups.id }).from(schema.groups).limit(1);
  if (existing.length) {
    throw new Error(`${dbName} already has a group in it; drop the database to reseed`);
  }

  // 3. Movies from TMDB.
  const movieIds: number[] = [];
  for (const tmdbId of TMDB_IDS) {
    try {
      movieIds.push(await cacheMovie(tmdbId));
      process.stdout.write(".");
    } catch (e) {
      console.warn(`\nskipped TMDB ${tmdbId}: ${(e as Error).message}`);
    }
  }
  console.log(`\ncached ${movieIds.length} movies`);
  const castOf = new Map<number, number[]>();
  for (const id of movieIds) {
    const rows = await db
      .select({ personId: schema.movieCredits.personId })
      .from(schema.movieCredits)
      .where(
        and(
          eq(schema.movieCredits.movieId, id),
          eq(schema.movieCredits.role, "cast"),
          lt(schema.movieCredits.order, 4),
        ),
      )
      .orderBy(asc(schema.movieCredits.order));
    castOf.set(
      id,
      rows.map((r) => r.personId),
    );
  }
  // How good each movie "really" is, so ratings agree more than chance.
  const quality = new Map(movieIds.map((id) => [id, 5.5 + rand() * 3.5]));

  // 4. Group and members.
  const [group] = await db
    .insert(schema.groups)
    .values({ name: "Demo Movie Club", inviteCode: "DEMO-CLUB", nominationCap: 2 })
    .returning();
  const users = await db
    .insert(schema.users)
    .values(MEMBERS.map(({ name, email }) => ({ name, email })))
    .returning();
  await db.insert(schema.groupMembers).values(
    users.map((u, i) => ({
      groupId: group.id,
      userId: u.id,
      role: MEMBERS[i].admin ? ("admin" as const) : ("member" as const),
    })),
  );
  await db
    .insert(schema.libraryItems)
    .values(movieIds.map((movieId) => ({ groupId: group.id, movieId, addedBy: pick(users).id })));

  // 5. Two years of movie nights, January 2025 through last month.
  const now = new Date();
  const months: string[] = [];
  for (let d = new Date(2025, 0, 1); d < new Date(now.getFullYear(), now.getMonth(), 1);) {
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`);
    d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  }
  const unwatched = new Set(shuffle(movieIds));

  for (const [mi, month] of months.entries()) {
    const latest = mi === months.length - 1;
    const pool = [...unwatched];
    // Everyone throws in one or two; popular leftovers come back round after round.
    const noms: { movieId: number; userId: number }[] = [];
    for (const u of shuffle(users)) {
      for (let k = 0; k < (rand() < 0.35 ? 2 : 1); k++) {
        const options = pool.filter((m) => !noms.some((n) => n.movieId === m));
        if (options.length > 1) noms.push({ movieId: pick(options.slice(0, 12)), userId: u.id });
      }
    }

    const order = shuffle(noms);
    const suggested = order[order.length - 1].movieId;
    const override = rand() < 0.12;
    const winner = override
      ? pick(pool.filter((m) => !noms.some((n) => n.movieId === m)))
      : suggested;
    unwatched.delete(winner);

    const day = 8 + Math.floor(rand() * 18);
    const [cycle] = await db
      .insert(schema.cycles)
      .values({
        groupId: group.id,
        month,
        status: "watched",
        suggestedMovieId: suggested,
        winnerMovieId: winner,
        overrideReason: override ? pick(OVERRIDES) : null,
        watchDate: `${month.slice(0, 8)}${String(day).padStart(2, "0")}`,
      })
      .returning();

    // Nominations, knocked out one by one; the occasional undone spin.
    for (const [i, n] of order.entries()) {
      const out = i < order.length - 1 ? i + 1 : null;
      await db.insert(schema.nominations).values({ cycleId: cycle.id, ...n, eliminatedRound: out });
      if (out === null) continue;
      if (rand() < 0.15) {
        await db.insert(schema.spins).values({
          cycleId: cycle.id,
          round: out,
          eliminatedMovieId: pick(order.slice(i)).movieId,
          animationVariant: pick(VARIANTS),
          undone: true,
        });
      }
      await db.insert(schema.spins).values({
        cycleId: cycle.id,
        round: out,
        eliminatedMovieId: n.movieId,
        animationVariant: pick(VARIANTS),
      });
    }

    // Who came, and what they thought.
    const q = quality.get(winner)!;
    for (const [ui, u] of users.entries()) {
      const m = MEMBERS[ui];
      const present = rand() < 0.86;
      await db.insert(schema.attendance).values({ cycleId: cycle.id, userId: u.id, present });
      // Alex hasn't rated last month yet, so the demo shows the hidden-reviews state.
      if (!present || (latest && m.admin) || rand() < 0.08) continue;
      const take = m.contrarian ? 11 - q : q;
      const rating = Math.max(1, Math.min(10, Math.round(take + m.bias + (rand() - 0.5) * 3)));
      const cast = castOf.get(winner) ?? [];
      await db.insert(schema.reviews).values({
        cycleId: cycle.id,
        movieId: winner,
        userId: u.id,
        rating,
        notes: rand() < 0.6 ? pick(NOTES) : null,
        favPersonId: cast.length && rand() < 0.5 ? pick(cast) : null,
      });
    }
  }

  // 6. This month's round, open for nominations.
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  const [open] = await db
    .insert(schema.cycles)
    .values({ groupId: group.id, month: thisMonth, status: "nominating" })
    .returning();
  const left = shuffle([...unwatched]);
  await db
    .insert(schema.nominations)
    .values(
      users.slice(1, 5).map((u, i) => ({ cycleId: open.id, movieId: left[i], userId: u.id })),
    );

  console.log(
    `seeded ${dbName}: ${users.length} members, ${months.length} movie nights. Sign in as ${MEMBERS[0].email}.`,
  );
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
