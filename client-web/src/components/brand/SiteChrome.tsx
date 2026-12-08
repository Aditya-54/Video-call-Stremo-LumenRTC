import { Heart } from 'lucide-react';
import { BRAND } from '@/app/brand';
import Logo from './Logo';
import GitHubStar, { GitHubIcon } from './GitHubStar';

/** Top bar used on the landing and matchmaking pages. */
export function SiteHeader() {
  return (
    <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5">
      <Logo />
      <nav className="flex items-center gap-2 sm:gap-3" aria-label="Project links">
        <a
          href={BRAND.githubProfileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm text-stone-300 transition-colors hover:text-white sm:inline-flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          <GitHubIcon />@{BRAND.githubHandle}
        </a>
        <GitHubStar />
      </nav>
    </header>
  );
}

/** Footer with developer credit and source links. */
export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="relative z-10 border-t border-white/10">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-stone-400 sm:flex-row">
        <p className="flex items-center gap-1.5">
          © {year} {BRAND.name} · Built with
          <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" aria-label="love" />
          by
          <a
            href={BRAND.githubProfileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-stone-200 hover:text-amber-300"
          >
            @{BRAND.githubHandle}
          </a>
        </p>
        <div className="flex items-center gap-5">
          <a href={BRAND.repoUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">
            Source code
          </a>
          <a href={`${BRAND.repoUrl}/issues`} target="_blank" rel="noopener noreferrer" className="hover:text-white">
            Report a bug
          </a>
        </div>
      </div>
    </footer>
  );
}
