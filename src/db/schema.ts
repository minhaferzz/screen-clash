import {
  boolean,
  customType,
  date,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const id = () => integer().primaryKey().generatedAlwaysAsIdentity();
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

// ── People & groups ────────────────────────────────────────────────────────

export const users = pgTable("users", {
  id: id(),
  email: text().notNull().unique(),
  name: text().notNull(),
  /** Where their photo is served (versioned so browsers can cache it); null shows initials */
  avatarUrl: text(),
  createdAt: createdAt(),
});

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/** Profile photos, kept in Postgres so the normal database backup includes them. */
export const avatars = pgTable("avatars", {
  userId: integer()
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** A square WebP, AVATAR_SIZE px */
  image: bytea().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const groups = pgTable("groups", {
  id: id(),
  name: text().notNull(),
  inviteCode: text().notNull().unique(),
  /** Max nominations per member per round */
  nominationCap: integer().notNull().default(2),
  /** Which kind of game the picker opens on ("chance" or "together"); null means chance */
  defaultFamily: text(),
  /** Games Surprise me won't draw. Stored as exclusions so new games are in by default. */
  surpriseExcluded: text().array().notNull().default([]),
  createdAt: createdAt(),
});

export const memberRole = pgEnum("member_role", ["admin", "member"]);

export const groupMembers = pgTable(
  "group_members",
  {
    groupId: integer()
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: memberRole().notNull().default("member"),
    joinedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] })],
);

// ── TMDB cache ─────────────────────────────────────────────────────────────

export const movies = pgTable("movies", {
  id: id(),
  tmdbId: integer().notNull().unique(),
  title: text().notNull(),
  originalTitle: text(),
  releaseDate: date(),
  year: integer(),
  overview: text(),
  tagline: text(),
  posterPath: text(),
  backdropPath: text(),
  runtime: integer(),
  genres: jsonb().$type<string[]>().notNull().default([]),
  tmdbRating: real(),
  trailerKey: text(),
  raw: jsonb(),
  cachedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const people = pgTable("people", {
  id: id(),
  tmdbId: integer().notNull().unique(),
  name: text().notNull(),
  /** TMDB gender: 0 unknown, 1 female, 2 male, 3 non-binary */
  gender: integer().notNull().default(0),
  profilePath: text(),
});

export const creditRole = pgEnum("credit_role", ["cast", "director"]);

export const movieCredits = pgTable(
  "movie_credits",
  {
    id: id(),
    movieId: integer()
      .notNull()
      .references(() => movies.id, { onDelete: "cascade" }),
    personId: integer()
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    role: creditRole().notNull(),
    character: text(),
    order: integer().notNull().default(0),
  },
  (t) => [unique().on(t.movieId, t.personId, t.role)],
);

/** The group's library: movies saved for some future movie night. */
export const libraryItems = pgTable(
  "library_items",
  {
    groupId: integer()
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    movieId: integer()
      .notNull()
      .references(() => movies.id, { onDelete: "cascade" }),
    addedBy: integer().references(() => users.id, { onDelete: "set null" }),
    addedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.movieId] })],
);

// ── Movie nights (rounds) & the spinner──────────────────────────────────────

/**
 * nominating → choosing (nominations closed, a selector is narrowing the nominees) →
 * scheduled (a movie is locked in) → watched.
 */
export const cycleStatus = pgEnum("cycle_status", [
  "nominating",
  "choosing",
  "scheduled",
  "watched",
]);

export const cycles = pgTable(
  "cycles",
  {
    id: id(),
    groupId: integer()
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    status: cycleStatus().notNull().default("nominating"),
    /**
     * How this round picks its movie (see src/lib/selectors.ts). Set when nominations
     * close; null while they're open, or if the movie was picked without a selector.
     */
    selector: text(),
    /** A selector's own option, e.g. mystery pick's "pick" (chosen door wins) or "knockout" */
    selectorMode: text(),
    /** Head to head: everyone votes on each matchup before someone taps the winner */
    liveVotes: boolean().notNull().default(true),
    /** What the selector landed on */
    suggestedMovieId: integer().references(() => movies.id),
    /** What we actually watched — may differ from the suggestion or the nominees */
    winnerMovieId: integer().references(() => movies.id),
    overrideReason: text(),
    /** The movie night's date. Optional until it's decided; set once watched. */
    watchDate: date(),
    createdAt: createdAt(),
  },
  // One round in progress per group at a time; any number of nights per month.
  (t) => [
    uniqueIndex("cycles_one_open_per_group")
      .on(t.groupId)
      .where(sql`${t.status} <> 'watched'`),
  ],
);

export const nominations = pgTable(
  "nominations",
  {
    id: id(),
    cycleId: integer()
      .notNull()
      .references(() => cycles.id, { onDelete: "cascade" }),
    movieId: integer()
      .notNull()
      .references(() => movies.id),
    userId: integer()
      .notNull()
      .references(() => users.id),
    eliminatedRound: integer(),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.cycleId, t.movieId)],
);

export const spins = pgTable("spins", {
  id: id(),
  cycleId: integer()
    .notNull()
    .references(() => cycles.id, { onDelete: "cascade" }),
  round: integer().notNull(),
  eliminatedMovieId: integer()
    .notNull()
    .references(() => movies.id),
  animationVariant: text(),
  undone: boolean().notNull().default(false),
  createdAt: createdAt(),
});

/**
 * Head to head: one row per matchup in the bracket. Round 1 is created when the selector
 * starts; a free pass is a round-1 row with no movie B, decided on creation. Each later
 * matchup is created once both matchups feeding it are decided: slot k of round r + 1 is
 * the winners of slots 2k and 2k + 1 of round r.
 */
export const matchups = pgTable(
  "matchups",
  {
    id: id(),
    cycleId: integer()
      .notNull()
      .references(() => cycles.id, { onDelete: "cascade" }),
    round: integer().notNull(),
    slot: integer().notNull(),
    movieAId: integer()
      .notNull()
      .references(() => movies.id),
    /** Null for a free pass */
    movieBId: integer().references(() => movies.id),
    winnerMovieId: integer().references(() => movies.id),
    decidedBy: integer().references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp({ withTimezone: true }),
    /** The tally stays hidden until someone taps Show votes */
    votesShown: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.cycleId, t.round, t.slot)],
);

/** Live votes on a matchup: one per person, changing your mind replaces it. */
export const matchupVotes = pgTable(
  "matchup_votes",
  {
    matchupId: integer()
      .notNull()
      .references(() => matchups.id, { onDelete: "cascade" }),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    movieId: integer()
      .notNull()
      .references(() => movies.id),
    votedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.matchupId, t.userId] })],
);

/**
 * Mystery pick: each nominee hides behind a numbered door, shuffled when the selector
 * starts. A door is opened once; who opened it and when.
 */
export const doors = pgTable(
  "doors",
  {
    cycleId: integer()
      .notNull()
      .references(() => cycles.id, { onDelete: "cascade" }),
    number: integer().notNull(),
    movieId: integer()
      .notNull()
      .references(() => movies.id),
    openedBy: integer().references(() => users.id, { onDelete: "set null" }),
    openedAt: timestamp({ withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.cycleId, t.number] })],
);

// ── Watching ───────────────────────────────────────────────────────────────

export const reviews = pgTable(
  "reviews",
  {
    id: id(),
    cycleId: integer()
      .notNull()
      .references(() => cycles.id, { onDelete: "cascade" }),
    movieId: integer()
      .notNull()
      .references(() => movies.id),
    userId: integer()
      .notNull()
      .references(() => users.id),
    /** 1–10 */
    rating: integer(),
    notes: text(),
    favPersonId: integer().references(() => people.id),
    favQuote: text(),
    createdAt: createdAt(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.cycleId, t.userId)],
);

export const attendance = pgTable(
  "attendance",
  {
    cycleId: integer()
      .notNull()
      .references(() => cycles.id, { onDelete: "cascade" }),
    userId: integer()
      .notNull()
      .references(() => users.id),
    present: boolean().notNull().default(true),
  },
  (t) => [primaryKey({ columns: [t.cycleId, t.userId] })],
);

// ── Awards ─────────────────────────────────────────────────────────────────

/**
 * An awards night, for any stretch of movie nights (a year, a quarter, custom dates).
 * Started by an admin; one at a time per group. Moves nominating → voting → revealed.
 */
export const awardStatus = pgEnum("award_status", ["nominating", "voting", "revealed"]);

export const awardEvents = pgTable(
  "award_events",
  {
    id: id(),
    groupId: integer()
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    /** 1st, 2nd, … in order of creation; never renumbered */
    number: integer().notNull(),
    /** Saved when it starts ("2nd Demo Movie Club Awards"), so renaming the group doesn't rewrite it */
    name: text().notNull(),
    /** The movie nights it honors, both ends included */
    periodStart: date().notNull(),
    periodEnd: date().notNull(),
    status: awardStatus().notNull().default("nominating"),
    /**
     * The live reveal, driven by an admin: 0 is the lobby, 2k + 1 shows award k sealed and
     * 2k + 2 opened, and past the last award the curtain call (see revealPosition).
     */
    revealStep: integer().notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.groupId, t.number),
    uniqueIndex("award_events_one_open_per_group")
      .on(t.groupId)
      .where(sql`${t.status} <> 'revealed'`),
  ],
);

export const awardCategoryType = pgEnum("award_category_type", ["movie", "person", "member"]);

export const awardCategories = pgTable("award_categories", {
  id: id(),
  eventId: integer()
    .notNull()
    .references(() => awardEvents.id, { onDelete: "cascade" }),
  name: text().notNull(),
  type: awardCategoryType().notNull(),
  /** Where its nominee pool comes from (see POOLS in src/lib/awards-shared.ts); "writein" has none */
  pool: text().notNull().default("writein"),
  sortOrder: integer().notNull().default(0),
});

/**
 * Everything anyone has nominated in a category. Identified by a key ("m12" a movie,
 * "p5-m12" a performance, "u3" a member, "w:…" a write-in). The most-nominated make the
 * ballot when nominations close.
 */
export const awardNominees = pgTable(
  "award_nominees",
  {
    id: id(),
    categoryId: integer()
      .notNull()
      .references(() => awardCategories.id, { onDelete: "cascade" }),
    key: text().notNull(),
    movieId: integer().references(() => movies.id),
    personId: integer().references(() => people.id),
    userId: integer().references(() => users.id, { onDelete: "set null" }),
    writeIn: text(),
    onBallot: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.categoryId, t.key)],
);

/** Who nominated what: up to three per member per category. */
export const awardNominations = pgTable(
  "award_nominations",
  {
    nomineeId: integer()
      .notNull()
      .references(() => awardNominees.id, { onDelete: "cascade" }),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.nomineeId, t.userId] })],
);

/** A secret ranked ballot: one per member per category, favorite first. */
export const ballots = pgTable(
  "ballots",
  {
    id: id(),
    categoryId: integer()
      .notNull()
      .references(() => awardCategories.id, { onDelete: "cascade" }),
    userId: integer()
      .notNull()
      .references(() => users.id),
    rankedNomineeIds: integer().array().notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.categoryId, t.userId)],
);
