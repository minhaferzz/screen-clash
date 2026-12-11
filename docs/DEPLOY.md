# Deploying Screen Clash

Unraid (with the Docker templates or Docker Compose), published to friends through a Cloudflare Tunnel with Cloudflare Access in front. Not using Cloudflare? See [Signing in](#signing-in-without-cloudflare-access) for the other two ways.
Nothing here runs until you do these steps.

```
GitHub (push tag v*) ──Action──▶ ghcr.io/<you>/screen-clash:latest
                                          │ docker compose pull
Unraid /mnt/user/appdata/screen-clash/ ─────┘
  ├─ docker-compose.yml   (from deploy/)
  ├─ .env                 (from deploy/.env.example)
  └─ data/                (the database, photos, and backups/ — created on first start)

Friend ─▶ Cloudflare Access (email check) ─▶ Tunnel ─▶ cloudflared ─▶ app:3000
```

## Files

| File | What it does |
|---|---|
| `.github/workflows/publish-image.yml` | Builds the image on every push to `main` (`:edge`) and every `v*` tag (`:latest` and the version) and pushes it to GHCR. |
| `deploy/docker-compose.yml` | Production stack: `app` (pulled from GHCR), optional `cloudflared`. |
| `deploy/.env.example` | Every production setting, with notes. |
| `deploy/restore.sh` | Restores one of the app's daily backups (asks first). |
| `deploy/unraid/screen-clash.xml` | Unraid Docker template. The other way to install on Unraid. |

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

Two ways in. **The template** is the usual Unraid way: one container you set up in the Docker tab's form. **Compose** keeps everything in one file and adds the optional bundled `cloudflared`. Pick one.

### 3a. With the Docker template

1. Get the template onto Unraid. From the terminal:
   ```bash
   cd /boot/config/plugins/dockerMan/templates-user
   wget -O my-screen-clash.xml https://raw.githubusercontent.com/minhaferzz/screen-clash/main/deploy/unraid/screen-clash.xml
   ```
2. **Docker → Add Container → Template: screen-clash.** Fill in:
   - **Data folder:** leave `/mnt/user/appdata/screen-clash/data` unless you want it elsewhere.
   - **TMDB API key**, **Public URL**, and (for `cloudflare` mode) the two **Cloudflare** values from step 2.
   - Under *Show more settings*: **Sign-in mode** (`cloudflare`, `header`, or `invite`), **Sign-in header** and **Trusted proxy addresses** (for `header` mode), plus optional Radarr and backup settings.
3. Apply. The container shows *healthy* once it's up; the database is created by itself. With `cloudflare` or `header` mode, point your tunnel or proxy at `http://<unraid-ip>:3000` and open your public URL (the Unraid IP alone gives an error, because sign-in happens at Cloudflare or your proxy). The first person in creates the group and becomes admin, so open it yourself first.

Updating: Docker tab → *Check for Updates*, or Watchtower.

### 3b. With Docker Compose

1. Install the **Compose Manager** plugin (Apps tab).
2. Make the folder and copy the two files in:
   ```bash
   mkdir -p /mnt/user/appdata/screen-clash
   # copy deploy/docker-compose.yml and deploy/.env.example (renamed to .env) into it
   chmod 600 /mnt/user/appdata/screen-clash/.env
   ```
3. Fill in `.env`.
4. Start it (Compose Manager → add stack pointing at that folder, or from a terminal):
   ```bash
   cd /mnt/user/appdata/screen-clash
   docker compose --profile tunnel pull
   docker compose --profile tunnel up -d
   ```
   Drop `--profile tunnel` if you use your own cloudflared. The database is created in `data/` on first start.
5. Check: `docker compose ps` shows `app` as *healthy*; `https://movies.example.com` asks for your Cloudflare login, then shows the app. The first person in creates the group and becomes admin, so open it yourself first.

## 4. Backups

Nothing to set up: the app copies its database to `data/backups/screen-clash-YYYY-MM-DD.db` once a day, checks the copy, and deletes ones older than 14 days (`BACKUP_KEEP_DAYS`; `0` turns them off, `BACKUP_DIR` puts them elsewhere).
Check one appears after the first start. Then copy the data folder off the server too (Unraid's appdata backup, rclone, etc.): a backup on the same disks is not a backup if the server dies.

**Restore:** `./restore.sh /mnt/user/appdata/screen-clash/data/backups/screen-clash-YYYY-MM-DD.db` — type `RESTORE` to confirm. It stops the app, puts the backup in place (keeping the current database next to it as `screen-clash.db.before-restore-…`), and starts the app again.

## 5. Updating

```bash
cd /mnt/user/appdata/screen-clash
docker compose --profile tunnel pull && docker compose --profile tunnel up -d
```
Or let **Watchtower** do it: the `app` container carries the `com.centurylinklabs.watchtower.enable=true` label.
Migrations only move forward; rolling back to an older version means restoring a backup made before the update (there's one from the same day in `data/backups/`).

## Upgrading from 1.x (Postgres)

2.0 keeps everything in one SQLite file instead of a separate Postgres container. The first start copies your data over by itself; your Postgres data is only read, never changed, so you can always go back.

1. **Add the data folder** to the app container:
   - Unraid template: Docker tab → edit *screen-clash* → *Add another Path, Port, Variable…* → Path, container path `/data`, host path `/mnt/user/appdata/screen-clash/data`. Keep the *Database URL* setting as it is.
   - Compose: in your **current** `docker-compose.yml`, add under `app:` → `volumes:` the line `- ${DATA_DIR:-.}/data:/data` (the same folder the new compose file uses, so step 4 finds the copied database). Keep the `db` service for now.
2. **Update** as usual (*Check for Updates* / `docker compose pull && docker compose up -d`). Leave the database container running.
3. The log shows `moved N rows from Postgres`, and the app starts. Check that your history, stats and photos are there.
4. **Clean up**, when you're happy: remove the *Database URL* setting and the *screen-clash-db* container (Compose: switch to the new `deploy/docker-compose.yml` and `.env.example`, without the `db` service). Remove the old User Scripts backup job too. The old `postgres/` folder can go once you're sure.

If the data folder isn't mapped, the app doesn't touch anything and shows a page saying how to add it. If the copy fails, nothing is changed and the log says why; to keep using 1.x meanwhile, set the image tag to the last 1.x release, `1.1` (`APP_TAG=1.1` with Compose, `…/screen-clash:1.1` in the template).

## Signing in without Cloudflare Access

`AUTH_MODE` picks how the app knows who is who. `cloudflare` is what the steps above set up. The other two:

### `header`: another sign-in proxy

For Authelia, Authentik, oauth2-proxy, Tailscale Serve, or any proxy that signs people in and passes their email (or username) on in a header. Set `AUTH_MODE=header` and `AUTH_HEADER` to that header's name:

| Proxy | `AUTH_HEADER` |
|---|---|
| Authelia | `Remote-Email` |
| Authentik (proxy provider) | `X-authentik-email` |
| oauth2-proxy (`--set-xauthrequest` or `--pass-user-headers`) | `X-Forwarded-Email` |
| Tailscale Serve | `Tailscale-User-Login` |

Anyone can send that header, so the app only believes it from **`AUTH_TRUSTED_PROXIES`**: a comma-separated list of addresses or CIDR ranges. Requests from anywhere else have the header dropped, so they aren't signed in, and the server log names the address it ignored (handy for finding your proxy's address).

- **Unset**, it trusts this machine and private networks (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `::1`, `fc00::/7`). That stops a port forwarded to the internet by mistake, and works with a proxy in another Docker container. But anyone else on your network could still sign in as anyone by talking to the port directly.
- **Better:** set it to your proxy alone, e.g. its container's address (`docker inspect authelia | grep IPAddress`) or its Docker network's range (`172.18.0.0/16`). Give the containers fixed addresses if they move on restart.
- Also keep `APP_BIND=127.0.0.1` (or put the app on a Docker network only the proxy shares) so the port isn't published at all.

The address checked is the one the connection really came from, never `X-Forwarded-For`, which anyone can send too. Live games also use WebSockets (`/socket.io`), so make sure your reverse proxy passes WebSocket upgrades through.

#### Setup examples (`header`)

<details>
<summary><strong>Caddy + Authelia</strong></summary>

In `.env` (leave `CF_ACCESS_*` empty; skip `--profile tunnel`):

```env
APP_URL=https://movies.example.com
TMDB_API_KEY=...
AUTH_MODE=header
AUTH_HEADER=Remote-Email
# Container IP or Docker network range of Caddy (e.g. docker inspect caddy | grep IPAddress)
AUTH_TRUSTED_PROXIES=172.18.0.5
```

In your `Caddyfile` (Caddy passes WebSocket upgrades automatically):

```caddyfile
movies.example.com {
    forward_auth authelia:9091 {
        uri /api/authz/forward-auth
        copy_headers Remote-Email
    }
    reverse_proxy screen-clash:3000
}
```

</details>

<details>
<summary><strong>Tailscale Serve (tailnet-only, no extra proxy container)</strong></summary>

Tailscale Serve terminates HTTPS, injects `Tailscale-User-Login` (and strips any client-supplied copy), and proxies from localhost on the host.

In `.env`:

```env
APP_URL=https://your-machine.your-tailnet.ts.net
APP_BIND=127.0.0.1
APP_PORT=3000
TMDB_API_KEY=...
AUTH_MODE=header
AUTH_HEADER=Tailscale-User-Login
AUTH_TRUSTED_PROXIES=127.0.0.1,::1
```

Then expose the app on your tailnet:

```bash
tailscale serve --bg http://127.0.0.1:3000
```

</details>

<details>
<summary><strong>Authentik (Proxy Provider) + Nginx / Nginx Proxy Manager</strong></summary>

In `.env`:

```env
APP_URL=https://movies.example.com
TMDB_API_KEY=...
AUTH_MODE=header
AUTH_HEADER=X-authentik-email
AUTH_TRUSTED_PROXIES=172.18.0.5
```

In your Authentik outpost / Nginx config:
- Forward the `X-authentik-email` header from the `auth_request` subrequest to the upstream `http://<app>:3000` (see Authentik's Nginx Proxy Provider snippet).
- Enable **Websockets Support** (or `Upgrade` / `Connection` headers) so `/socket.io` live games work, and forward `X-Forwarded-Proto $scheme` and `X-Forwarded-Host $http_host`.

</details>

<details>
<summary><strong>oauth2-proxy</strong></summary>

In `.env`:

```env
APP_URL=https://movies.example.com
TMDB_API_KEY=...
AUTH_MODE=header
AUTH_HEADER=X-Forwarded-Email
AUTH_TRUSTED_PROXIES=172.18.0.5
```

Run `oauth2-proxy` in front of Screen Clash with `--pass-user-headers=true` (or `--set-xauthrequest=true`) and `--upstream=http://screen-clash:3000` (with WebSockets allowed on the proxy/ingress in front).

</details>

### `invite`: no proxy

The group's invite link is the way in. Opening it asks for a name and signs that browser in; nobody needs an account anywhere. The first person to open the app sets up the group and becomes admin, so open it yourself first.

- **Other devices:** Settings → *Sign in on another device* gives each member a personal link. Resetting it makes a new one and signs out their other devices.
- **Sessions** are cookies signed with `AUTH_SECRET`. Leave it empty and the app makes one and keeps it in the database (so backups have it); setting or changing `AUTH_SECRET` later signs everyone out.
- **Someone who shouldn't be in:** an admin removes them in Settings → Admins (which also signs them out), then resets the invite link so they can't come back with it.
- **Who gets in** is whoever has the invite link, so share it only with the group. Serve the app over https (a tunnel or a reverse proxy) if it's reachable from outside your network, so links and cookies can't be read on the way.

#### Quick setup (`invite`)

1. Set `.env` (leave `CF_ACCESS_*`, `AUTH_HEADER`, and `AUTH_TRUSTED_PROXIES` empty; `AUTH_SECRET` is optional, >=32 characters if set):
   ```env
   APP_URL=https://movies.example.com
   TMDB_API_KEY=...
   AUTH_MODE=invite
   # AUTH_SECRET=
   ```
2. Expose it:
   - **Behind a reverse proxy (HTTPS):** point Caddy/Nginx/Traefik at `http://<host>:3000`, pass `X-Forwarded-Proto: https` (so session cookies are marked `Secure`) and allow WebSockets for `/socket.io`. With Caddy:
     ```caddyfile
     movies.example.com {
         reverse_proxy screen-clash:3000
     }
     ```
   - **With a Cloudflare Tunnel (no Access application):** add the public hostname in Cloudflare Zero Trust pointing at `http://app:3000` (or `http://<unraid-ip>:3000`) and skip creating an Access application.
   - **LAN-only (plain HTTP):** set `APP_BIND=0.0.0.0` and `APP_URL=http://<server-ip>:3000`.
3. Open the app yourself first — you'll land on `/welcome` to name yourself and the group and become admin — then copy the invite link from the home page or Settings for friends.

Members are tied to how they're identified: `cloudflare` and `header` both match people by email (so switching between them keeps existing members if both proxies pass the same email), whereas `invite` creates session-based accounts. Switching to or from `invite` later means everyone joins again as a new member.

## Checklist before inviting friends

- [ ] `AUTH_MODE` is `cloudflare`, `header` or `invite` (the compose file and the image refuse `dev`).
- [ ] With `cloudflare` or `header`, the app port isn't reachable from the internet: only the tunnel or proxy should reach it.
- [ ] With `header`, `AUTH_TRUSTED_PROXIES` names your proxy (the start-up log says what it trusts).
- [ ] Access policy (or your proxy's rules) lists only the people you mean.
- [ ] The data folder is mapped, a backup has appeared in `data/backups/`, and a restore has been tried once.
- [ ] `APP_URL` is the public address, so invite links are right.
