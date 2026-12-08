# Screen Clash — Plan

A web app for a friend group that meets for movie nights (monthly, weekly, whenever; each night is named by its date): nominate movies, run an over-the-top elimination spinner, log what we watched with ratings/notes, and hold awards nights (yearly, quarterly, whenever).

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
- One group; invite link to join. Roles: admin, member. Admins can make others admins (the last one can't step down). Anyone can mark the night watched once its date comes; admins any time.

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

### 6. Awards
Any time, for any stretch of movie nights: a year, a quarter, or custom dates.
- **Started by an admin, whenever they like.** One event runs at a time; periods may overlap (quarterly events plus a year-end one is fine).
- **Period picker:** presets (this year, last year, this quarter, last quarter) or custom dates, inclusive. A timeline marks every movie night with its poster, the included nights are listed live (they're what fills the nominee pools), nights just outside the range are flagged with a one-tap "include it", and nights already in an earlier event get a note.
- **Name:** "{nth} {group name} Awards" by default ("2nd Demo Movie Club Awards"), subtitled with the period ("Honoring movie nights from Jan 1 to Mar 31, 2026"). The number is stored on the event (max + 1, never renumbered) and the name is saved at creation, so renaming the group doesn't rewrite past events. Admins can rename any event.
- **Categories:** editable defaults: Best Picture, Best Actor, Best Actress, Supporting, Director, Villain, Worst Movie, Best Pick (member); admins can rename, switch off, or add their own (write-ins only).
- **Nominee pools** from the period's movies + TMDB credits (gender splits actor/actress). A performance is lead *or* supporting, never both. Villain has no data to go on: the whole cast plus write-ins.
- **Phases, moved by an admin:** Nominations (up to 3 each, write-ins allowed; the 5 most-nominated make the ballot) → Voting (secret ranked ballots; instant runoff, ties broken by lowest overall ranking) → Reveal. Deadlines are optional reminders, never automatic. A banner nudges everyone who still has something to do ("Nominations are open", "Voting is open", "Live now" during the show), like live votes. Nomination counts stay secret, so nobody piles onto the leader.
- **Live reveal:** the admin opens each envelope and every screen follows over Socket.IO (party on the TV, phones in hand). Afterwards the results stay browsable with the count round by round, and are fixed like the watch log.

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

### 8. Movie selectors — more ways to choose
The wheel is one way to get from nominees to a pick. Each round can use a different **selector**, chosen when nominations close. Every selector is a live show, run together like the spinner. **The group watches online**, spread out on a voice call with a screen share for the movie, so everyone opens the app on their own computer and the server keeps every screen playing the same thing (smoother than screen-sharing the animation). There's no driver or host: **anyone can press the buttons**, as anyone can spin the wheel now, while everyone argues it out on the call.

**How selectors plug in (shared by all of them)**
- Every selector does one job: turn the nominees into a **suggested pick**. Everything after that is shared: the lock-in page ("the selector suggests; you decide"), 🚨 OBJECTION, the winner reveal, the watch log and stats.
- **Two families.** Selectors come in two kinds, matching the two moods of a movie night:
  - 🎲 **Leave it to chance**: hands-off, luck decides. The wheel, the race, prize drop, hot potato.
  - 🤝 **Decide together**: the group chooses. Head to head, mystery pick.
- **Picking one.** When nominations close, the first question is the mood: "How are we picking tonight? 🎲 Leave it to chance · 🤝 Decide together". Then choose a game from that family, or tap **Surprise me** to draw one at random **from that family** (so a quick-spin night never lands on a long bracket). A random draw gets its own little reveal. Each round stores its selector (and so its family).
- Movies knocked out by any selector use the same "out in round N" mark the wheel uses, so This Round and the cards work unchanged.
- The homepage's Next movie night card, This Round, and the "To the spinner" button point to the round's selector.
- The server records every move (like it records spins) and broadcasts it over the existing per-round Socket.IO room, so every screen plays the same thing, a reload picks up where things are, and undo works.

**Anyone can press (no driver)**
- Every screen has the controls (start, pick the winner, open a door, undo), like the spinner.
- **First tap wins.** Each move names what it's for (this matchup, this door). The server takes the first one and ignores a second for something already decided; the other screens just update to show the result. A wrong tap is fixed with Undo.
- **Every move says who made it**, e.g. "Sam picked Heat", with Undo right there. On a call you can't see who reached for the button, so when your tap loses to someone else's you see why. Call lag makes these "I'll get it" clashes more likely online; the server still settles who was first.
- Considered and dropped: a driver role (I'll drive, take over, hand off). It's extra steps and plumbing, and first tap wins plus "who did it" plus Undo covers the clashes. If it gets chaotic, it can be added later without changing anything else.

**The selectors**

| Family | Selector | Best for | How it works |
|---|---|---|---|
| 🎲 Chance | **The Showdown** (wheel) | Up to ~10 movies | What we have now: spin, knock out one movie per spin until one is left. |
| 🎲 Chance | **The Race** | Up to ~10 movies | Posters race in lanes; random bursts and stumbles; everyone can cheer. |
| 🎲 Chance | **Prize Drop** | Up to ~10 movies | A token bounces down a peg board into movie slots. |
| 🎲 Chance | **Hot Potato** | Any size | A lit fuse jumps between posters; whichever it blows up on is out. |
| 🤝 Together | **Head to Head** | Any size | A bracket of matchups, two posters at a time; everyone votes and argues on the call, anyone taps the winner. |
| 🤝 Together | **Mystery Pick** | A few movies | Posters hidden behind numbered doors; the group calls a door blind. |

**Head to head**
1. **The bracket:** nominees are shuffled into pairs. With an odd number, or anything that isn't a power of two, some movies get a free pass into round 2 so the bracket evens out. 8 movies is 7 matchups; 16 is 15.
2. **A matchup:** the two posters face off on screen (reusing the spinner's final-two VS look). Anyone taps the winner; the loser goes out with a knockout exit and an "RIP" for whoever nominated it, like the spinner. The next matchup slides in.
3. **Live votes (on by default):** on a call people talk over each other and there's no show of hands, so each matchup opens with a quick vote (it can be turned off for a round, and then anyone just taps the winner). You vote right on the matchup screen by clicking one of the two posters; anyone who has wandered to another page gets a "Vote now: Alien vs Heat" banner that takes them there. Changing your mind replaces your vote, and you can vote for your own nomination. Screens show how many have voted but **the tally stays hidden** until someone taps **Show votes** ("Alien 4 · Heat 2"), so nobody piles onto the leader. Votes are advice: anyone can then tap the winner, overrule, break a tie, or move on before everyone's voted. No closing rules and no tracking who's on the call. If votes misbehave, just tap the winner.
4. **The final:** the last matchup gets the full face-off treatment, then the usual winner reveal and lock-in.
5. Undo steps back one matchup; the bracket view shows how each movie got through.

**Mystery pick**
- The nominees shuffle behind numbered doors on screen. People shout a door number on the call and anyone opens it (or vote on a door, or a random member gets to call it). Optionally open doors one at a time, game-show style, knocking each one out, until the last door is the pick.
- Mostly a reveal animation on top of the group's blind choice; the cheapest selector to build.

**Chance games: the race, prize drop and hot potato**
Spinners in a different form: hands-off, and luck decides. They share the wheel's machinery: the **server decides each result** and broadcasts it, every screen plays the same animation, results are stored like spins (knocked-out movie + animation variant) so undo and re-run work, and the loser gets a knockout exit, an "RIP" for its nominator and sound. Like the wheel, **anyone can run them**. Each respects the intensity settings, mute, skip and reduced motion.

- **The race**
  - Posters line up in lanes and race to a finish line, with random bursts of speed, stumbles, a lead that changes hands and a photo finish. The server decides the finishing order up front; the animation tells that story.
  - Either one race where the winner is the pick, or **elimination heats** where last place is knocked out each heat until one movie is left (more drama with a big field).
  - **Cheering (optional):** everyone gets a Cheer button during a race; mashing it at your desk gives your favourite a small boost, and the screens show the cheers coming in. Cheers nudge the odds a little but luck still decides, so it stays hands-off. Builds on the live-vote plumbing.
- **Prize drop**
  - A tall peg board with a slot per movie along the bottom. A token is dropped, bounces down the pegs and lands in a slot: that movie is knocked out. Repeat until one is left; the board narrows as slots close. Or a single "winner drop" for a quick night.
  - The server picks the slot; the client plays a physics-style path that ends there.
- **Hot potato**
  - The nominees sit in a circle with a lit fuse that jumps randomly from poster to poster, ticking louder. When it blows, that movie is out. Each round the fuse gets shorter and the ticking faster, until one is left.
  - The server picks the loser and the fuse length; the client times the jumps to land there.

**Settings (admin, on the Settings page: your name in the top bar)** ✅
- The group's name is the exception: any member can rename it, admin or not (the chaos is part of the charm).
- Which family the picker opens on (Leave it to chance by default; a switch at the top flips to the other), and per family which selectors **Surprise me** can draw (all of them by default, the wheel included; stored as exclusions so new games are in). Surprise me shows when a family has at least two to draw from.

✅ A "luck vs. choice" stat on the Stats page, comparing how chance picks and group picks score (e.g. "Chance picks average 7.2, group picks 6.8").

**Not doing:** voting from anywhere over several days, a veto round (players taking turns striking movies) and ranked-choice voting. All were considered; keeping every selector a live show during the call avoids deadlines, reminders and waiting on slow voters.

## Data model (sketch)
```
users(id, name, email, avatar)
groups(id, name, invite_code)            group_members(group_id, user_id, role)
movies(id, tmdb_id, title, year, poster_path, runtime, genres, cached_json)
people(id, tmdb_id, name, gender, profile_path)
movie_credits(movie_id, person_id, role, character, order)
cycles(id, group_id, status, selector, selector_mode, live_votes, suggested_movie_id, winner_movie_id, override_reason, watch_date)  -- one open round per group; watch_date names the night
nominations(id, cycle_id, movie_id, user_id, eliminated_round)
spins(id, cycle_id, round, eliminated_movie_id, animation_variant, undone, created_at)
matchups(id, cycle_id, round, slot, movie_a_id, movie_b_id, winner_movie_id, decided_by, votes_shown)   -- head-to-head bracket
doors(cycle_id, number, movie_id, opened_by, opened_at)   -- mystery pick
matchup_votes(matchup_id, user_id, movie_id)                                           -- live votes, one per person per matchup
reviews(id, movie_id, cycle_id, user_id, rating, notes, fav_person_id, fav_quote)
attendance(cycle_id, user_id, present)   -- needed for attendance stats
award_events(id, group_id, number, name, period_start, period_end, status, reveal_step)  -- one open at a time
award_categories(id, event_id, name, type, pool, sort_order)   -- pool: which nominees it draws from
award_nominees(id, category_id, key, movie_id, person_id, user_id, write_in, on_ballot)
award_nominations(nominee_id, user_id)   -- up to 3 per member per category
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
   - ✅ 2c: **movie selectors** (see feature 8), in this order:
     ✅ 1. Groundwork (small): a `selector` on each round (the wheel for now), the "choosing" status replacing "spinning", and an explicit **close nominations** moment instead of the first spin closing them silently (undo back to the start reopens them). Links and the homepage card follow the round's selector.
     ✅ 2. **Head to head**, first tap wins: bracket with free passes, matchup face-offs, knockout exits, undo, bracket view, final and reveal. With two games to choose from, add the "How are we picking tonight?" picker: the two families and Surprise me per family.
     ✅ 3. **Live votes** for head to head: voting on the matchup screen (on by default), the "Vote now" banner on other pages, the hidden tally and Show votes.
     ✅ 4. **Mystery pick**: numbered doors, blind pick, optional door-by-door knockouts.
     ✅ 5. **Chance games**: generalise the wheel's server-decided rounds and exits so other animations can use them, then **hot potato** (simplest), **prize drop**, and **the race** (cheering last, once live votes exist).
     - Built: six games (the wheel, the race, prize drop, hot potato, head to head, mystery pick), the picker with Surprise me, live votes. Each game has its own folder under `src/app/night/`; the pieces they share (house rules, knockout log, stage overlays, the play sequence, the mode picker, seeded randomness) are in `night/shared/`. Chance games store each knockout as a spin, and one big race stores a spin per loser, undone together.
     - Not yet: cheering in the race (the server decides the order before the race starts, so cheers would need it decided at the finish instead).
     - Done since: admin settings (above); the watch log and night pages name the game, and "How we got here" tells it the way it played (knockout order, the bracket with who called each matchup and any shown votes, the doors in the order they opened); "Luck vs. choice" on the Stats page (average score for chance picks, group picks, overruled picks and no-game picks, and per game).
3. ✅ **History, reviews & stats v1** — watch log, movie pages, ratings/notes with hide-until-submitted, attendance check-in, Stats page with group/member/spinner stats.
   - Still open: importing nights from before the app (backfill form).
4. **Awards** — ✅ event setup (period picker, auto-name, categories), nominee pools, nominations with write-ins, ranked ballots, instant-runoff count, live envelope reveal, nav banner.
   - Not yet: award stats (on the Stats and movie pages), deadline reminders.
5. **Polish** — Year in Review, stat callouts across the app, calendar invite, mobile pass, theater theme, replay + clip export.
6. **Deploy** — image publishing, Cloudflare Tunnel + Access, backup job.

## Open questions (defaults assumed)
- Single group only? *(assumed yes)*
- Cloudflare Access vs. in-app passkey login? *(assumed Cloudflare Access)*
- Can people vote for their own picks in awards? *(assumed yes)*
