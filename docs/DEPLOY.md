# Deploying Screen Clash

Unraid (with the Docker templates or Docker Compose), published to friends through a Cloudflare Tunnel with Cloudflare Access in front.
Nothing here runs until you do these steps.

```
GitHub (push tag v*) ──Action──▶ ghcr.io/<you>/screen-clash:latest
                                          │ docker compose pull
Unraid /mnt/user/appdata/screen-clash/ ─────┘
  ├─ docker-compose.yml   (from deploy/)
  ├─ .env                 (from deploy/.env.example)
  └─ postgres/            (database files, created on first start)

Friend ─▶ Cloudflare Access (email check) ─▶ Tunnel ─▶ cloudflared ─▶ app:3000 ─▶ db
```

## Files

| File | What it does |
|---|---|
| `.github/workflows/publish-image.yml` | Builds the image on every push to `main` (`:edge`) and every `v*` tag (`:latest` and the version) and pushes it to GHCR. |
| `deploy/docker-compose.yml` | Production stack: `db`, `app` (pulled from GHCR), optional `cloudflared`. |
| `deploy/.env.example` | Every production setting, with notes. |
| `deploy/backup.sh` | Nightly `pg_dump`, verified, with pruning. For Unraid User Scripts. |
| `deploy/restore.sh` | Restores one of those dumps (asks first). |
| `deploy/unraid/screen-clash.xml`, `screen-clash-db.xml` | Unraid Docker templates: the app, and its Postgres. The other way to install on Unraid. |

The root `docker-compose.yml` stays as the local/dev stack that builds from source.

## 1. Publish the image (one time)

1. Push this repo to GitHub, then cut a first release: `git tag v1.0.0 && git push --tags`. Check **Actions** for a green run. The templates and compose file pull `:latest`, which only exists once a release has been tagged.
2. The image appears under your profile → **Packages** → `screen-clash`. It starts **private**. Either:
   - make it public (Package settings → Change visibility), or
   - keep it private and log Unraid in once: create a GitHub token with only `read:packages`, then on Unraid run
     `docker login ghcr.io -u <github-user>` and paste the token as the password.
3. Releases: each `git tag vX.Y.Z && git push --tags` moves `:latest` and publishes `:X.Y.Z` and `:X.Y`. Pushes to `main` only update `:edge`, so the server only sees an update when you release. Use `:edge` (`APP_TAG=edge`) for a server that should follow every push, or pin a version to update only when you change it.

## 2. Cloudflare (one time)

**Tunnel:** Zero Trust → Networks → Tunnels → Create → Cloudflared → *Docker*. Copy the token (the part after `--token`) into `TUNNEL_TOKEN`.
Add a **public hostname**, e.g. `movies.example.com`, with service:
- `http://app:3000` if you use the bundled `cloudflared` (`--profile tunnel`), or
- `http://<unraid-ip>:3000` if you use a cloudflared you already run (then set `APP_BIND=0.0.0.0`, or `127.0.0.1` if that cloudflared uses host networking).

**Access:** Zero Trust → Access → Applications → Add → *Self-hosted*, domain `movies.example.com`.
- Policy: *Allow* → *Include* → **Emails** (list each friend), or an Access group.
- Login method: One-time PIN is enough.
- Copy the application's **AUD tag** into `CF_ACCESS_AUD`, and your team domain (`<team>.cloudflareaccess.com`) into `CF_ACCESS_TEAM_DOMAIN`.

Inviting someone = add their email to the Access policy, then send them the app's invite link.

## 3. Unraid (one time)

Two ways in. **Templates** are the usual Unraid way: two containers you set up in the Docker tab's forms. **Compose** keeps everything in one file and adds the optional bundled `cloudflared`. Pick one.

### 3a. With the Docker templates

1. Get the templates onto Unraid. From the terminal:
   ```bash
   cd /boot/config/plugins/dockerMan/templates-user
   wget -O my-screen-clash-db.xml https://raw.githubusercontent.com/minhaferzz/screen-clash/main/deploy/unraid/screen-clash-db.xml
   wget -O my-screen-clash.xml https://raw.githubusercontent.com/minhaferzz/screen-clash/main/deploy/unraid/screen-clash.xml
   ```
2. **Docker → Add Container → Template: screen-clash-db.** Set a long random password (`openssl rand -base64 24`). Apply.
3. **Docker → Add Container → Template: screen-clash.** Fill in:
   - **Database URL:** `postgres://movienight:<password>@<unraid-ip>:5432/movienight`. URL-encode `/ @ : +` in the password, or pick one without them.
   - **TMDB API key**, **Public URL**, and the two **Cloudflare** values from step 2.
   - Radarr is under *Show more settings*, optional.
4. Apply. The container shows *healthy* once it's up; migrations run by themselves. Point the tunnel at `http://<unraid-ip>:3000` and open your public URL (the Unraid IP alone gives an error, because sign-in happens at Cloudflare). The first person in creates the group and becomes admin, so open it yourself first.

Backups and restores work the same (section 4): the scripts find the `screen-clash-db` and `screen-clash` containers by name. Updating: Docker tab → *Check for Updates*, or Watchtower.

### 3b. With Docker Compose

1. Install the **Compose Manager** plugin (Apps tab) and the **User Scripts** plugin.
2. Make the folder and copy the two files in:
   ```bash
   mkdir -p /mnt/user/appdata/screen-clash
   # copy deploy/docker-compose.yml and deploy/.env.example (renamed to .env) into it
   chmod 600 /mnt/user/appdata/screen-clash/.env
   ```
3. Fill in `.env`. Generate the DB password with `openssl rand -base64 24`.
4. Start it (Compose Manager → add stack pointing at that folder, or from a terminal):
   ```bash
   cd /mnt/user/appdata/screen-clash
   docker compose --profile tunnel pull
   docker compose --profile tunnel up -d
   ```
   Drop `--profile tunnel` if you use your own cloudflared. Migrations run automatically on start.
5. Check: `docker compose ps` shows `app` as *healthy*; `https://movies.example.com` asks for your Cloudflare login, then shows the app. The first person in creates the group and becomes admin, so open it yourself first.

**Moving existing data:** if you've been using the app locally, back up there (`deploy/backup.sh` with `COMPOSE_PROJECT=screen-clash`), copy the `.dump` to Unraid, start the stack once, then run `deploy/restore.sh <file>`.

## 4. Backups

User Scripts → Add New Script → `screen-clash-backup` → paste `deploy/backup.sh` → schedule **Daily** (or custom `30 4 * * *`).
Defaults: dumps to `/mnt/user/backups/screen-clash/`, keeps 30 days. Override with `BACKUP_DIR` / `KEEP_DAYS` at the top of the script.
Run it once by hand and check a `.dump` file appears. Copy that share off the server too (Unraid's backup tools, rclone, etc.): a backup on the same disks is not a backup if the server dies.

**Restore:** `./restore.sh /mnt/user/backups/screen-clash/screen-clash-YYYYMMDD-HHMMSS.dump` — type `RESTORE` to confirm. It stops the app, replaces the database, and starts the app again.

## 5. Updating

```bash
cd /mnt/user/appdata/screen-clash
docker compose --profile tunnel pull && docker compose --profile tunnel up -d
```
Or let **Watchtower** do it: the `app` container carries the `com.centurylinklabs.watchtower.enable=true` label.
Take a backup before updates that include database migrations (new files in `drizzle/`). Migrations only move forward; rolling back means restoring a backup.

## Checklist before inviting friends

- [ ] `AUTH_MODE` is forced to `cloudflare` by the compose file (it is; don't override it).
- [ ] The app port isn't reachable from the internet: only the tunnel should reach it.
- [ ] Access policy lists only the people you mean.
- [ ] A backup has run and a restore has been tried once.
- [ ] `APP_URL` is the public address, so invite links are right.
