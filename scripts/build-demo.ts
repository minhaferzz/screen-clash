/**
 * Build a static browser-only bundle of the /games practice showcase into dist-demo/
 * for GitHub Pages (no server, database, or TMDB API key required).
 */
import fs from "node:fs";
import path from "node:path";
import esbuild from "esbuild";
import { compile, optimize } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";

const OUT_DIR = path.resolve("dist-demo");
const SHIMS_DIR = path.resolve("demo/shims");

const demoShimsPlugin: esbuild.Plugin = {
  name: "demo-shims",
  setup(build) {
    build.onResolve({ filter: /^next\/link$/ }, () => ({
      path: path.join(SHIMS_DIR, "next-link.tsx"),
    }));
    build.onResolve({ filter: /^next\/dynamic$/ }, () => ({
      path: path.join(SHIMS_DIR, "next-dynamic.tsx"),
    }));
    build.onResolve({ filter: /^socket\.io-client$/ }, () => ({
      path: path.join(SHIMS_DIR, "socket-io-client.ts"),
    }));
    build.onResolve({ filter: /\/game-backend$/ }, (args) => {
      // Allow the shim itself to import types from the real game-backend module.
      if (path.resolve(args.importer).startsWith(SHIMS_DIR)) return;
      return { path: path.join(SHIMS_DIR, "game-backend.tsx") };
    });
  },
};

const INDEX_HTML = `<!doctype html>
<html lang="en" class="h-full antialiased">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Try the games · Screen Clash</title>
    <meta
      name="description"
      content="Try all six live movie-night picker games from Screen Clash right in your browser."
    />
    <link rel="icon" href="./icon.svg" type="image/svg+xml" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      rel="stylesheet"
      href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;500;600;700&display=swap"
    />
    <style>
      :root {
        --font-inter: "Inter", system-ui, -apple-system, sans-serif;
        --font-bebas: "Bebas Neue", Impact, sans-serif;
      }
    </style>
    <link rel="stylesheet" href="./demo.css" />
  </head>
  <body class="flex min-h-full flex-col font-sans">
    <div id="root" class="flex min-h-full flex-1 flex-col"></div>
    <script type="module" src="./demo.js"></script>
  </body>
</html>
`;

async function main() {
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  await esbuild.build({
    entryPoints: [path.resolve("demo/entry.tsx")],
    outfile: path.join(OUT_DIR, "demo.js"),
    bundle: true,
    minify: true,
    format: "esm",
    target: "es2022",
    jsx: "automatic",
    tsconfig: path.resolve("tsconfig.json"),
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [demoShimsPlugin],
  });

  const cssInput = fs.readFileSync(path.resolve("src/app/globals.css"), "utf8");
  const compiler = await compile(cssInput, {
    base: path.resolve("src/app"),
    from: path.resolve("src/app/globals.css"),
    onDependency: () => {},
  });
  const scanner = new Scanner({
    sources: [
      { base: path.resolve("demo"), pattern: "**/*.{ts,tsx}", negated: false },
      { base: path.resolve("src/app/games"), pattern: "**/*.{ts,tsx}", negated: false },
      { base: path.resolve("src/app/night"), pattern: "**/*.{ts,tsx}", negated: false },
      { base: path.resolve("src/components"), pattern: "**/*.{ts,tsx}", negated: false },
    ],
  });
  const builtCss = compiler.build(scanner.scan());
  const optimizedCss = optimize(builtCss, { file: "demo.css", minify: true }).code;
  fs.writeFileSync(path.join(OUT_DIR, "demo.css"), optimizedCss);

  fs.copyFileSync(path.resolve("public/tmdb-logo.svg"), path.join(OUT_DIR, "tmdb-logo.svg"));
  fs.copyFileSync(path.resolve("public/poster-missing.svg"), path.join(OUT_DIR, "poster-missing.svg"));
  fs.copyFileSync(path.resolve("src/app/icon.svg"), path.join(OUT_DIR, "icon.svg"));
  fs.writeFileSync(path.join(OUT_DIR, "index.html"), INDEX_HTML);
  fs.writeFileSync(path.join(OUT_DIR, ".nojekyll"), "");

  const jsKb = (fs.statSync(path.join(OUT_DIR, "demo.js")).size / 1024).toFixed(1);
  const cssKb = (fs.statSync(path.join(OUT_DIR, "demo.css")).size / 1024).toFixed(1);
  console.log(`Built static games demo in dist-demo/ (demo.js ${jsKb} kB, demo.css ${cssKb} kB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
