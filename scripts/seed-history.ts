/**
 * Give your *dev* group a past: about a year of watched movie nights with nominations,
 * spins, attendance and reviews, so the Watch log and Stats have something to show.
 *
 *   npm run seed:history              # add history to your dev group
 *   npm run seed:history -- --remove  # take it all out again
 *
 * Your real members take part alongside four made-up friends (emails end in @seed.test).
 * Your open round is left alone, and its nominees are never picked as past winners.
 * Refuses to run unless AUTH_MODE=dev, and refuses to seed twice.
 *
 * Movies it adds to the library are credited to the friends, so they go with them too.
 *
 * --remove deletes every watched night that has a nomination from a @seed.test friend,
 * then the friends themselves. Nights you watch for real stay, as long as you didn't
 * sign in as one of the friends to nominate in them.
 * Needs TMDB_API_KEY (read from .env) for posters, cast and genres.
 */
const SEED_DOMAIN = "@seed.test";
const remove = process.argv.includes("--remove");

if (process.env.AUTH_MODE !== "dev" || process.env.NODE_ENV === "production") {
  throw new Error("Refusing to run: seed:history is for dev databases only (AUTH_MODE=dev)");
}

// Seeded RNG so every run tells the same story.
let seed = 20250301;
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

const FRIENDS = [
  { name: "Jordan Hale", bias: -1.4 },
  { name: "Riley Chen", bias: 0.6 },
  { name: "Sam Ortiz", bias: 1.1 },
  { name: "Taylor Brooks", bias: -0.2, contrarian: true },
];

// Crowd-pleasers, classics and a few divisive ones (TMDB ids).
const TMDB_IDS = [
  603, 680, 155, 27205, 120, 105, 18, 62, 348, 694, 78, 496243, 545611, 438631, 157336, 11, 85, 862,
  129, 597, 9806, 115, 329, 550, 274, 807, 1891, 13, 238, 122,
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
const VARIANTS = ["burn", "shatter", "rejected", "projector", "trapdoor", "anvil", "abducted"];

async function main() {
  const { sharedClient } = await import("../src/db/client");
  const { runMigrations } = await import("../src/db/migrate");
  await sharedClient().execute("pragma journal_mode = wal");
  await runMigrations(sharedClient());
  const { db, schema } = await import("../src/db");
  const { eq, and, asc, lt, like, inArray, ne } = await import("drizzle-orm");

  const friendsInDb = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(like(schema.users.email, `%${SEED_DOMAIN}`));
  const friendIds = friendsInDb.map((f) => f.id);

  if (remove) {
    if (!friendIds.length) {
      console.log("Nothing to remove: no seeded history found.");
      process.exit(0);
    }
    // Every watched night a seeded friend nominated in is a seeded night.
    const seededNights = await db
      .selectDistinct({ id: schema.cycles.id })
      .from(schema.cycles)
      .innerJoin(schema.nominations, eq(schema.nominations.cycleId, schema.cycles.id))
      .where(
        and(eq(schema.cycles.status, "watched"), inArray(schema.nominations.userId, friendIds)),
      );
    const nightIds = seededNights.map((c) => c.id);
    if (nightIds.length) {
      // Nominations, spins, reviews and attendance go with their night.
      await db.delete(schema.cycles).where(inArray(schema.cycles.id, nightIds));
    }
    // Anything else the friends touched, then the friends (memberships go with them).
    await db.delete(schema.libraryItems).where(inArray(schema.libraryItems.addedBy, friendIds));
    await db.delete(schema.nominations).where(inArray(schema.nominations.userId, friendIds));
    await db.delete(schema.reviews).where(inArray(schema.reviews.userId, friendIds));
    await db.delete(schema.attendance).where(inArray(schema.attendance.userId, friendIds));
    await db.delete(schema.ballots).where(inArray(schema.ballots.userId, friendIds));
    await db.delete(schema.users).where(inArray(schema.users.id, friendIds));
    console.log(`Removed ${nightIds.length} seeded nights and ${friendIds.length} seeded friends.`);
    process.exit(0);
  }

  if (friendIds.length) {
    throw new Error("History is already seeded. Run with --remove first to reseed.");
  }

  // Which group: the only one, or GROUP_ID when there are several.
  const groups = await db.select().from(schema.groups).orderBy(asc(schema.groups.id));
  const wanted = process.env.GROUP_ID ? Number(process.env.GROUP_ID) : null;
  const group = wanted
    ? groups.find((g) => g.id === wanted)
    : groups.length === 1
      ? groups[0]
      : null;
  if (!group) {
    throw new Error(
      groups.length
        ? `Found ${groups.length} groups; pick one with GROUP_ID=<id> (${groups.map((g) => `${g.id}: ${g.name}`).join(", ")})`
        : "No group yet: sign in to the dev app and create one first",
    );
  }

  // Real members take part; their tastes sit in the middle.
  const real = await db
    .select({ id: schema.users.id, role: schema.groupMembers.role })
    .from(schema.groupMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId))
    .where(eq(schema.groupMembers.groupId, group.id));
  const friends = await db
    .insert(schema.users)
    .values(
      FRIENDS.map((f) => ({
        name: f.name,
        email: `${f.name.split(" ")[0].toLowerCase()}${SEED_DOMAIN}`,
      })),
    )
    .returning();
  await db
    .insert(schema.groupMembers)
    .values(friends.map((u) => ({ groupId: group.id, userId: u.id, role: "member" as const })));
  const members = [
    ...real.map((r) => ({ id: r.id, bias: 0, contrarian: false, isAdmin: r.role === "admin" })),
    ...friends.map((u, i) => ({
      id: u.id,
      bias: FRIENDS[i].bias,
      contrarian: !!FRIENDS[i].contrarian,
      isAdmin: false,
    })),
  ];

  // Movies, minus whatever's up for the open round.
  const { cacheMovie } = await import("../src/lib/movies");
  const openNoms = await db
    .select({ movieId: schema.nominations.movieId })
    .from(schema.nominations)
    .innerJoin(schema.cycles, eq(schema.cycles.id, schema.nominations.cycleId))
    .where(and(eq(schema.cycles.groupId, group.id), ne(schema.cycles.status, "watched")));
  const reserved = new Set(openNoms.map((n) => n.movieId));
  const movieIds: number[] = [];
  for (const tmdbId of TMDB_IDS) {
    try {
      const id = await cacheMovie(tmdbId);
      if (!reserved.has(id)) movieIds.push(id);
      process.stdout.write(".");
    } catch (e) {
      console.warn(`\nskipped TMDB ${tmdbId}: ${(e as Error).message}`);
    }
  }
  console.log(`\ncached ${movieIds.length} movies`);
  await db
    .insert(schema.libraryItems)
    .values(movieIds.map((movieId) => ({ groupId: group.id, movieId, addedBy: pick(friends).id })))
    .onConflictDoNothing();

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

  // About a year of nights, every two to four weeks, the last one a week or more ago.
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const now = new Date();
  const lastNight = new Date(now.getTime() - 7 * 86400000);
  const dates: string[] = [];
  for (let d = new Date(now.getFullYear() - 1, now.getMonth(), 9); d < lastNight;) {
    dates.push(iso(d));
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * (2 + Math.floor(rand() * 3)));
  }
  const unwatched = new Set(shuffle(movieIds));

  for (const [mi, date] of dates.entries()) {
    const latest = mi === dates.length - 1;
    const pool = [...unwatched];
    // Everyone throws in one or two; popular leftovers come back round after round.
    const noms: { movieId: number; userId: number }[] = [];
    for (const m of shuffle(members)) {
      for (let k = 0; k < (rand() < 0.3 ? 2 : 1); k++) {
        const options = pool.filter((id) => !noms.some((n) => n.movieId === id));
        if (options.length > 1) noms.push({ movieId: pick(options.slice(0, 12)), userId: m.id });
      }
    }
    // Make sure a friend nominated, so --remove can recognise the night.
    if (!noms.some((n) => friends.some((f) => f.id === n.userId))) noms[0].userId = friends[0].id;

    const order = shuffle(noms);
    const suggested = order[order.length - 1].movieId;
    const override = rand() < 0.12;
    const spare = pool.filter((id) => !noms.some((n) => n.movieId === id));
    const winner = override && spare.length ? pick(spare) : suggested;
    unwatched.delete(winner);

    const [cycle] = await db
      .insert(schema.cycles)
      .values({
        groupId: group.id,
        status: "watched",
        suggestedMovieId: suggested,
        winnerMovieId: winner,
        overrideReason: winner !== suggested ? pick(OVERRIDES) : null,
        watchDate: date,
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
    for (const m of members) {
      const present = rand() < 0.86;
      await db.insert(schema.attendance).values({ cycleId: cycle.id, userId: m.id, present });
      // Admins haven't rated the last night yet, so you see the hidden-reviews state.
      if (!present || (latest && m.isAdmin) || rand() < 0.08) continue;
      const take = m.contrarian ? 11 - q : q;
      const rating = Math.max(1, Math.min(10, Math.round(take + m.bias + (rand() - 0.5) * 3)));
      const cast = castOf.get(winner) ?? [];
      await db.insert(schema.reviews).values({
        cycleId: cycle.id,
        movieId: winner,
        userId: m.id,
        rating,
        notes: rand() < 0.6 ? pick(NOTES) : null,
        favPersonId: cast.length && rand() < 0.5 ? pick(cast) : null,
      });
    }
  }

  console.log(
    `Seeded "${group.name}": ${dates.length} watched nights, ${friends.length} friends (${SEED_DOMAIN}). ` +
      "Undo with: npm run seed:history -- --remove",
  );
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
