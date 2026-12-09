import { createServer } from "node:http";
import { DATA_DIR } from "../db/prepare";

/**
 * Served instead of the app when the data folder isn't mapped (see prepareDatabase):
 * one page saying what to fix, and an unhealthy health check so Docker shows it too.
 */
export function serveSetupNeeded(port: number, hostname: string) {
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Screen Clash: one setting to add</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1rem;color:#eee;background:#111}
code{background:#222;padding:.1em .35em;border-radius:4px}</style></head><body>
<h1>One setting to add</h1>
<p>Screen Clash now keeps everything in a single folder, and this container doesn't have that folder mapped to your server yet, so nothing would be saved. Your data hasn't been touched.</p>
<p><b>Unraid:</b> Docker tab → edit the container → <i>Add another Path</i>: container path <code>${DATA_DIR}</code>, host path <code>/mnt/user/appdata/screen-clash/data</code>. Apply.</p>
<p><b>Docker Compose:</b> add <code>- \${DATA_DIR:-.}/data:${DATA_DIR}</code> under the app's <code>volumes:</code> and run <code>docker compose up -d</code>.</p>
<p>When it starts again, an existing Postgres database is copied over automatically.</p>
</body></html>`;
  createServer((req, res) => {
    if (req.url?.startsWith("/api/health")) {
      res.writeHead(503, { "Content-Type": "application/json" }).end('{"ok":false,"reason":"data folder not mapped"}');
      return;
    }
    res.writeHead(503, { "Content-Type": "text/html; charset=utf-8" }).end(page);
  }).listen(port, hostname, () => console.log(`> Screen Clash setup page on http://localhost:${port}`));
}
