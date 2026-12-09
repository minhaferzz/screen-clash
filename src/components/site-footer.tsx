import Link from "next/link";

/**
 * TMDB attribution, required by their API terms: the notice plus their logo, kept
 * smaller than our own branding. See https://www.themoviedb.org/about/logos-attribution
 * Also a quiet way into the practice games.
 */
export function SiteFooter() {
  return (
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
            src="/tmdb-logo.svg"
            alt="The Movie Database (TMDB)"
            width={77}
            height={10}
            className="h-2.5 w-auto"
          />
        </a>
        <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        <Link href="/games" className="shrink-0 transition-colors hover:text-gold sm:ml-auto">
          Try the games →
        </Link>
      </div>
    </footer>
  );
}
