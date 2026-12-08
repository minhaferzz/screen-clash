# Movie Night — Plan

A web app for a friend group that meets for movie nights (monthly, weekly, whenever; each night is named by its date): nominate movies, run an over-the-top elimination spinner, log what we watched with ratings/notes, and hold year-end awards.

## Decisions
- **Hosting:** self-hosted on Unraid via Docker Compose, exposed with a Cloudflare Tunnel.
- **Spinner is a suggestion, not binding.** The group can override and lock in any movie.
- **Spinner is a show.** Heavy animation, sound, drama — with intensity settings and a skip button.

## Stack
| Layer | Choice |
|---|---|
| App | Next.js (App Router) + TypeScript + Tailwind, built as a standalone Docker image with a custom server |
| Database | Postgres 16 (container), Drizzle ORM + migrations |
| Auth | Cloudflare Access in front (email allow-list); the app verifies the Access JWT with `jose`. Local dev uses a `/dev-login` page. (Auth.js not needed.) |
| Realtime | Socket.IO on the app's custom server (synced spinner) |
| Movie data | TMDB API, cached in our DB on add; images loaded from TMDB CDN |
| Charts | Recharts |
| Animation | GSAP (wheel, timelines), PixiJS / WebGL shaders (burn/shatter/melt), canvas-confetti, Howler.js (sound), CSS/SVG/Lottie (curtains, marquee lights, film grain) |

## Features

### 1. Group & members
- One group; invite link to join. Roles: admin, member.

### 2. Nominations for the next movie night
- TMDB search-as-you-type → add to the next movie night's list.
- Configurable cap per person (default 2), no duplicates, warn if already watched.
- Card: poster, year, runtime, nominator.
- Optional carry-over of non-winners to the next movie night.

### 3. Elimination spinner — "The Showdown"
- **Pre-show:** lights dim, posters fly in, film-leader countdown.
- **Wheel:** poster slices, neon rim with chasing marquee bulbs, wind-up → blur → slow crawl, ticking pointer, random fake-outs.
- **Elimination:** loser gets a random exit (burn, shatter, REJECTED stamp, projector melt, trapdoor) + sound; "RIP" shout-out to the nominator; wheel rebuilds, each round tenser.
- **Final two:** split-screen VS face-off, heartbeat, zoom + shake.
- **Winner reveal:** envelope, drumroll, curtains part, golden spotlight, popcorn confetti, fanfare, trailer behind poster, title card.
- **Loose rules:** anyone can spin, re-spin a round, undo an elimination, or skip the wheel.
- **🚨 OBJECTION 🚨:** record scratch, VETOED stamp, pick any nominee or any TMDB movie → gets its own winner reveal. Optional override reason.
- Server decides each round's result and broadcasts it; every client plays the same animation in sync.
- Settings: intensity (Chill / Normal / Full Hollywood), skip-to-result, mute, respects reduced motion.
- Replays stored as (results + animation picks) so a night can be replayed later.

### 4. Watch log
- Timeline/grid of watched movies: date, picker, group average rating.
- Movie page: TMDB details (cast, director, synopsis, trailer) + group reviews.

### 5. Ratings & notes
- One rating per member per movie (1–10), optional notes, favorite performance, favorite quote.
- Others' ratings hidden until you submit yours.

### 6. Year-end awards
- Admin creates the event; editable default categories: Best Picture, Best Actor, Best Actress, Supporting, Director, Villain, Worst Movie, Best Pick (member).
- Nominees auto-filled from the year's movies + TMDB credits (gender field splits actor/actress); write-ins allowed.
- Phases: Nominations → Voting → Reveal. Secret ballots; ranked-choice tally with tie-break.
- Envelope-style reveal page.

### 7. Ongoing stats
A live **Stats** page (plus small stat callouts sprinkled elsewhere) that updates as data comes in. Filter by year or all-time.

**Group**
- Movies watched, total hours watched, attendance streak.
- Average group rating over time (line chart), best/worst-rated movies.
- Genre, decade, and runtime breakdowns; most frequent actors/directors across our picks.
- "Most divisive" movie (highest rating spread) and "unanimous" movies.

**Members**
- Picks: nominations made, wins, win rate, average rating of their winning picks ("whose taste wins").
- Ratings: average given, harshest/most generous critic, "hot take" score (how far they deviate from the group average).
- Taste compatibility matrix — who rates most like whom (rating correlation).
- Attendance record.

**Spinner**
- Eliminations by animation type, longest-surviving nominee that never won ("always the bridesmaid"), most-nominated-never-picked.
- Override/OBJECTION count and how vetoed picks would have rated vs. what we watched instead.
- Average rounds per night, re-spins and undos.

**Awards**
- Past winners by year, most-awarded actor, members' prediction accuracy (did your ballot match the winner).

**Fun callouts**
- On a movie page: "Rated 1.4 above group average," "Alex's 3rd win."
- On the spinner: "This movie has survived 4 spins."
- **Year in Review** — a Wrapped-style animated recap in December, leading into the awards.

Implementation: SQL views / aggregate queries over existing tables (no separate pipeline at this scale), charts with **Recharts**, cached and refreshed on writes.

## Data model (sketch)
```
users(id, name, email, avatar)
groups(id, name, invite_code)            group_members(group_id, user_id, role)
movies(id, tmdb_id, title, year, poster_path, runtime, genres, cached_json)
people(id, tmdb_id, name, gender, profile_path)
movie_credits(movie_id, person_id, role, character, order)
cycles(id, group_id, status, suggested_movie_id, winner_movie_id, override_reason, watch_date)  -- one open round per group; watch_date names the night
nominations(id, cycle_id, movie_id, user_id, eliminated_round)
spins(id, cycle_id, round, eliminated_movie_id, animation_variant, undone, created_at)
reviews(id, movie_id, cycle_id, user_id, rating, notes, fav_person_id, fav_quote)
attendance(cycle_id, user_id, present)   -- needed for attendance stats
award_events(id, group_id, year, status)
award_categories(id, event_id, name, type, gender_filter)
award_nominees(id, category_id, movie_id, person_id, user_id)
ballots(id, category_id, user_id, ranked_nominee_ids)
```

## Deployment (Unraid)
- Containers: `movienight-app`, `movienight-db` (+ optional `cloudflared` if not already running one).
- Managed with Compose Manager plugin.
- Volumes under `/mnt/user/appdata/movienight/` (`postgres/`, `media/`).
- Cloudflare Tunnel → `app:3000` (websockets supported). Cloudflare Access policy with friends' emails.
- Backups: nightly `pg_dump` via User Scripts (or Appdata Backup plugin) to a backup share.
- Updates: GitHub Action builds image → GHCR; Unraid pulls (manually or Watchtower).
- Config via `.env`: `TMDB_API_KEY`, `DATABASE_URL`, `AUTH_SECRET`, `CF_ACCESS_*`.
- Footprint: ~300–500 MB RAM.

## Phases
1. ✅ **Foundation** — scaffold, Dockerfile + docker-compose (dev = prod), Postgres + Drizzle schema, auth, group invite, TMDB search + caching.
2. **Nominations & spinner**
   - ✅ 2a: rounds (one per movie night), nominations, functional wheel with server-decided rounds, Socket.IO sync, undo/re-spin, lock-in/override screen.
   - ✅ 2b: the show — countdown, marquee bulbs, ticking pointer, motion blur, fake-outs, 18 knockout exits (one file each in `spin/exits/`) with RIP shout-outs — 11 family-friendly (incl. video game ones: game over, shot down, glitch, bricks) and 7 cartoon-violent behind a per-viewer “Violent exits” switch (sniped, guillotine, dynamite, plus arcade finishers with health bar → FINISH IT! → K.O.), final-two face-off, drumroll + curtains + popcorn winner reveal, OBJECTION → VETOED → overrule reveal, synthesized sound, per-viewer intensity/mute, skip, reduced motion.
     - Not yet: trailer behind the winner's poster, envelope, replays (spins already store their variant).
3. ✅ **History, reviews & stats v1** — watch log, movie pages, ratings/notes with hide-until-submitted, attendance check-in, Stats page with group/member/spinner stats.
   - Still open: importing nights from before the app (backfill form).
4. **Awards** — event setup, auto-nominees, ballots, ranked-choice tally, reveal, award stats.
5. **Polish** — Year in Review, stat callouts across the app, calendar invite, mobile pass, theater theme, replay + clip export.
6. **Deploy** — image publishing, Cloudflare Tunnel + Access, backup job.

## Open questions (defaults assumed)
- Single group only? *(assumed yes)*
- Cloudflare Access vs. in-app passkey login? *(assumed Cloudflare Access)*
- Can people vote for their own picks in awards? *(assumed yes)*
