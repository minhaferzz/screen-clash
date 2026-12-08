# Screen Clash

Movie-night picker for a friend group, however often you meet. See [PLAN.md](PLAN.md) for the roadmap.

**Phase 2a (done):** rounds per movie night (named by date), nominations, a live-synced elimination wheel (undo, re-spin, reset), and a lock-in screen that can override the wheel.

**Phase 1 (done):** Next.js + Postgres in Docker, Cloudflare Access sign-in, group + invite links, TMDB search with a local cache of movies, cast and directors.

## Local development

```bash
cp .env.example .env        # set TMDB_API_KEY and a POSTGRES_PASSWORD (also in DATABASE_URL)
docker compose up -d db     # Postgres on localhost:5432
npm install
npm run dev                 # http://localhost:3000 (Next.js + Socket.IO via server.ts)
```

`server.ts` isn't hot-reloaded: restart `npm run dev` after changing it or `src/server/`.

With `AUTH_MODE=dev` you sign in at `/dev-login` with any email. Use a second email
(e.g. in a private window) to test as another member. Migrations apply automatically on startup.

### Demo data

```bash
npm run seed:demo           # creates + fills a separate movienight_demo database
npm run dev:demo            # http://localhost:3010 against it; sign in as alex@demo.test
```

The seed only writes to a database whose name contains "demo", and refuses one that already
has a group (drop it to reseed: `docker compose exec db dropdb -U movienight movienight_demo`).
Dev-login cookies are shared across localhost ports, so signing in on one server signs you in on both.

Changing the schema (`src/db/schema.ts`): run `npm run db:generate` and commit the new file in `drizzle/`.

## Deploying on Unraid

1. Copy the repo to the server (e.g. `/mnt/user/appdata/screen-clash/src`), or pull it with git.
2. Create `.env` there from `.env.example`:
   - `AUTH_MODE=cloudflare`
   - `CF_ACCESS_TEAM_DOMAIN` and `CF_ACCESS_AUD` (see below)
   - `TMDB_API_KEY`, a strong `POSTGRES_PASSWORD`
   - `DATA_DIR=/mnt/user/appdata/screen-clash`
   - `APP_URL=https://movies.yourdomain.com`
3. With the Compose Manager plugin (or a shell): `docker compose up -d --build`.
4. Point your Cloudflare Tunnel public hostname at `http://<unraid-ip>:3000`
   (or `http://screen-clash-app-1:3000` if `cloudflared` shares a Docker network).

### Cloudflare Access

1. Zero Trust → Access → Applications → **Add a self-hosted application** for your hostname.
2. Policy: **Allow** → Include → *Emails* → your friends' addresses.
3. Copy the application's **AUD tag** into `CF_ACCESS_AUD`, and your team domain
   (`<team>.cloudflareaccess.com`) into `CF_ACCESS_TEAM_DOMAIN`.

The app verifies the signed `Cf-Access-Jwt-Assertion` header on every request, so it can't be
spoofed even from your LAN. The first person to open the app creates the group and becomes
admin; everyone else joins via the invite link (Settings, or "Copy invite link" on the home page).
Admins can make other members admins under Settings → Admins; the group always keeps at least one.

### Backups

```bash
docker exec screen-clash-db-1 pg_dump -U movienight movienight | gzip > /mnt/user/backups/screen-clash-$(date +%F).sql.gz
```

Run that nightly from the User Scripts plugin. Everything lives in Postgres, profile photos
included (small WebP squares in the `avatars` table), so the dump is a complete backup.

## License

[MIT](LICENSE)
