<p align="center">
  <img src="docs/brand/reel.svg" alt="Screen Clash logo" width="120">
</p>

<h1 align="center">Screen Clash</h1>

<p align="center">
  Pick, watch, rate, and award your movie nights.<br>
  A self-hosted movie-night picker for friend groups, however often you meet.<br>
  <a href="https://minhaferzz.github.io/screen-clash/"><strong>Try the live games demo →</strong></a>
</p>

<p align="center">
  <img src="docs/screenshots/home.jpg" alt="Home screen with the next movie night and library" width="900">
</p>

## Features

- **Movie night rounds & nominations** — Search movies via TMDB with local caching (details, cast, directors), enforce per-person nomination caps, and optionally send picks straight to Radarr.
- **Six live-synced picker games** — Every screen stays in sync over Socket.IO so everyone watches the same show on their own device:
  - **Leave it to chance:** *The Showdown* (elimination wheel), *The Race*, *Prize Drop*, and *Hot Potato*.
  - **Decide together:** *Head to Head* (bracket with hidden-tally live votes) and *Mystery Pick* (numbered doors).
  - Includes animated knockout exits, synthesized sound, undo/re-spin, per-viewer intensity/mute controls, and an **OBJECTION** override so the group always has the final call.
- **Watch log, ratings, stats & awards** — Track what you watched and who attended, submit 1–10 ratings and notes (others' scores stay hidden until you submit yours), explore group and member stats over time, and run year-end group awards with live reveals.
- **Private & self-hosted** — Built for a single friend group with invite links, admin roles (including member removal), and production sign-in via Cloudflare Access JWTs, a sign-in proxy header (Authelia, Authentik, oauth2-proxy, Tailscale Serve…), or invite links with signed sessions.

See [PLAN.md](PLAN.md) for the design notes.

## Screenshots

Once nominations close, choose how tonight's movie gets picked. Every game runs live over Socket.IO — the server decides each outcome so everyone watches the same show in sync. You can also **[play all 6 picker games in your browser](https://minhaferzz.github.io/screen-clash/)** with no server or account.

| The Showdown | Head to Head |
| :---: | :---: |
| ![Elimination wheel with one movie knocked out](docs/screenshots/game-showdown.jpg) | ![Two posters face off with hidden live votes](docs/screenshots/game-head-to-head.jpg) |

<details>
<summary><strong>See all 6 games &amp; more screenshots</strong></summary>

### Game Picker & More Games

<p align="center">
  <img src="docs/screenshots/game-picker.jpg" alt="Game picker: Leave it to chance or Decide together" width="760">
</p>

| The Race | Hot Potato |
| :---: | :---: |
| ![Posters crossing the finish line, last place out](docs/screenshots/game-race.jpg) | ![The fuse blows up on a poster](docs/screenshots/game-hot-potato.jpg) |
| **Prize Drop** | **Mystery Pick** |
| ![A token bouncing down the peg board](docs/screenshots/game-prize-drop.jpg) | ![Numbered doors, two opened and out](docs/screenshots/game-mystery-pick.jpg) |

### Around the App

| This round: nominees & winner | Rating a movie night |
| :---: | :---: |
| ![Nominees knocked out round by round](docs/screenshots/night.jpg) | ![Rating The Matrix with attendance](docs/screenshots/rate.jpg) |
| **Movie page (TMDB + group reviews)** | **Group stats** |
| ![Pulp Fiction with cast](docs/screenshots/movie.jpg) | ![Stats with scores over time](docs/screenshots/stats.jpg) |

<p align="center">
  <img src="docs/screenshots/home-mobile.jpg" alt="Home screen on mobile" width="240">
  &nbsp;&nbsp;
  <img src="docs/screenshots/night-mobile.jpg" alt="This round on mobile" width="240">
</p>

</details>

<sub>Screenshots captured from the included demo dataset (<code>npm run seed:demo</code>).</sub>

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Realtime | Custom Node server (`server.ts`) + Socket.IO |
| Database | SQLite (libSQL) + Drizzle ORM, one file, auto-migrated on startup, backed up daily |
| Auth | Cloudflare Access JWT (`jose`), a sign-in proxy's header, or invite links with signed sessions; `/dev-login` locally |
| Movie Data | TMDB API (cached locally in the database) |
| Packaging | Multi-stage Docker image (Node 24 Alpine) + Docker Compose |

## Local Development

### Prerequisites

- **Node.js 24+** (matches the `node:24-alpine` container)
- A free **[TMDB API key](https://www.themoviedb.org/settings/api)** (either the v3 API Key or v4 Read Access Token works)

### Quick Start

```bash
# 1. Configure environment variables
cp .env.example .env
# Edit .env and set TMDB_API_KEY

# 2. Install dependencies and start the dev server
npm install
npm run dev
```

Open **http://localhost:3000**. The database is created in `data/screen-clash.db` and migrations apply automatically on startup.

Coming from a 1.x dev setup on Postgres? Put your old `DATABASE_URL` in `.env` for one start (with Postgres running) and your data is copied into SQLite; then remove it.

### Signing In Locally

With `AUTH_MODE=dev` (the default in `.env.example`), visit `/dev-login` and sign in with any email address:

- The first user to sign in creates the group and becomes an admin.
- Open a private/incognito window and sign in with a second email to test multi-user flows (invite links, live voting, synced games).

To try sign-in without a proxy locally, set `AUTH_MODE=invite`: the first visit sets up the group, and the invite link signs new people in. Production can use `cloudflare`, `header` (Authelia, Authentik, oauth2-proxy…) or `invite`; see [docs/DEPLOY.md](docs/DEPLOY.md#signing-in-without-cloudflare-access).

### Running with Demo Data

Want a populated instance right away? Spin up the isolated demo database on port `3010`:

```bash
npm run seed:demo   # creates and seeds data/demo.db
npm run dev:demo    # starts on http://localhost:3010 (sign in as alex@demo.test)
```

> **Notes:**
> - `seed:demo` only writes to a database file whose name contains `demo` and refuses to overwrite an existing group. To reset it, delete the demo database and re-seed:
>   ```bash
>   rm -f data/demo.db*
>   npm run seed:demo
>   ```
> - Dev-login cookies are shared across `localhost` ports, so signing in on `:3000` also signs you in on `:3010`.

## Developer Guide

### Project Structure

```text
├── server.ts               # Custom Next.js + Socket.IO HTTP server
├── src/
│   ├── app/                # Next.js App Router pages & server actions
│   │   └── night/          # Picker games (spin, race, drop, potato, h2h, mystery) + shared/
│   ├── components/         # Shared UI components
│   ├── db/                 # Schema, client, startup (migrations, 1.x Postgres import)
│   ├── lib/                # Auth, TMDB client, Radarr integration, domain helpers
│   └── server/             # Socket.IO, daily backups
├── drizzle/                # Generated SQL migrations
├── drizzle-pg/             # 1.x Postgres migrations (used only to import old installs)
├── scripts/                # Demo & history seed scripts
├── deploy/                 # Production Compose file, Unraid template, .env.example, restore script
└── docs/                   # Deployment guide, brand assets, and screenshots
```

### Common Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js + Socket.IO dev server on `:3000` |
| `npm run dev:demo` | Start dev server against `data/demo.db` on `:3010` |
| `npm run seed:demo` | Create and populate `data/demo.db` |
| `npm run db:generate` | Generate a new Drizzle SQL migration after editing `src/db/schema.ts` |
| `npm run db:studio` | Open Drizzle Studio to browse the database |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |
| `npm run build` | Build Next.js and bundle `server.ts` to `dist/server.mjs` |
| `npm run build:demo` | Build the static browser-only games demo into `dist-demo/` |

### Good to Know

- **Custom server hot reload:** Changes to `server.ts` or `src/server/` are not hot-reloaded — restart `npm run dev` after editing them.
- **Database migrations:** Edit `src/db/schema.ts`, run `npm run db:generate`, and commit the new migration files in `drizzle/`. They are applied automatically when the server starts.
- **Optional Radarr integration:** Set `RADARR_URL` and `RADARR_API_KEY` in `.env` to let admins send movies directly to Radarr.

## Deployment

Screen Clash runs on Unraid (Docker templates) or any Docker host (Docker Compose). In production, you can sign people in with **Cloudflare Tunnel + Cloudflare Access**, another **sign-in proxy** (`AUTH_MODE=header`), or **invite links** with no proxy (`AUTH_MODE=invite`).

- **Recommended (prebuilt GHCR image):** Follow the step-by-step guide in [docs/DEPLOY.md](docs/DEPLOY.md), which covers GitHub Container Registry publishing, Cloudflare Tunnel & Access, [signing in without Cloudflare Access](docs/DEPLOY.md#signing-in-without-cloudflare-access) (Authelia, Authentik, oauth2-proxy, Tailscale Serve, or invite links), the Unraid template in `deploy/unraid/` or `deploy/docker-compose.yml`, backups, and upgrading from 1.x.
- **Build from source:** You can also deploy directly from a cloned repo using the root `docker-compose.yml`:
  ```bash
  cp .env.example .env   # set AUTH_MODE (cloudflare, header, or invite), TMDB_API_KEY, APP_URL
  docker compose up -d --build
  ```

Everything — including user avatars (stored as WebP) — lives in one SQLite file in the data folder. The app copies it to `data/backups/` every day (kept 14 days, `BACKUP_KEEP_DAYS`), so the data folder is all there is to back up.

## Credits

<a href="https://www.themoviedb.org/"><img src="public/tmdb-logo.svg" alt="TMDB" height="12"></a>

Movie data and images come from [The Movie Database (TMDB)](https://www.themoviedb.org/).
This product uses the TMDB API but is not endorsed or certified by TMDB.

## License

[MIT](LICENSE)

The TMDB logo in `public/tmdb-logo.svg` belongs to TMDB and isn't covered by the MIT license; it's used under [their attribution guidelines](https://www.themoviedb.org/about/logos-attribution).
