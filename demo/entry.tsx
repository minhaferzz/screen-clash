import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { isSelectorId } from "@/lib/selectors";
import { GamesShowcase } from "@/app/games/games-showcase";

const REPO_URL = "https://github.com/minhaferzz/screen-clash";

function initialGame() {
  const param = new URLSearchParams(window.location.search).get("game");
  return isSelectorId(param) ? param : "wheel";
}

function DemoApp() {
  return (
    <>
      <header className="border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <a href="./" className="font-display text-2xl tracking-wide text-gold">
            🎬 Screen Clash
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-muted transition-colors hover:text-gold"
          >
            Self-host on GitHub →
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
          Try the games
        </h1>
        <p className="mt-2 max-w-2xl text-muted">
          Every way we can pick a movie, with a sample lineup to play with. Spin, race and vote as
          much as you like: these are practice rounds in your browser, nothing is saved, and you
          don&apos;t need an account or server.
        </p>
        <GamesShowcase initial={initialGame()} />
      </main>

      <footer className="mt-auto border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-2 px-4 py-6 text-center text-xs text-muted sm:flex-row sm:gap-3 sm:px-6 sm:text-left">
          <a
            href="https://www.themoviedb.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 opacity-80 transition-opacity hover:opacity-100"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG */}
            <img
              src="./tmdb-logo.svg"
              alt="The Movie Database (TMDB)"
              width={77}
              height={10}
              className="h-2.5 w-auto"
            />
          </a>
          <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
          <a
            href={`${REPO_URL}/blob/main/docs/DEPLOY.md`}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 transition-colors hover:text-gold sm:ml-auto"
          >
            Deploy your own →
          </a>
        </div>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DemoApp />
  </StrictMode>,
);
