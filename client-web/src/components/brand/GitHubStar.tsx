import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { BRAND } from '@/app/brand';

const CACHE_KEY = 'lumenrtc.repoStars';

/** GitHub's mark (lucide-react has no brand icons). */
export function GitHubIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.56-.29-5.25-1.28-5.25-5.69 0-1.26.45-2.29 1.18-3.1-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.59.23 2.76.11 3.05.74.81 1.18 1.84 1.18 3.1 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

/** Live star count from the public GitHub API, cached for the session.
 * Returns null if it can't be fetched (offline, rate-limited): the button
 * still works without a number. */
function useRepoStars(): number | null {
  const [stars, setStars] = useState<number | null>(() => {
    const cached = sessionStorage.getItem(CACHE_KEY);
    return cached !== null ? Number(cached) : null;
  });

  useEffect(() => {
    if (stars !== null) return;
    const controller = new AbortController();
    fetch(BRAND.repoApiUrl, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { stargazers_count?: number } | null) => {
        if (typeof data?.stargazers_count === 'number') {
          sessionStorage.setItem(CACHE_KEY, String(data.stargazers_count));
          setStars(data.stargazers_count);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [stars]);

  return stars;
}

/** "Star on GitHub" button pointing at the project repository. */
export default function GitHubStar({ variant = 'outline' }: { variant?: 'outline' | 'solid' }) {
  const stars = useRepoStars();
  const base =
    'inline-flex items-center gap-2 rounded-full text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400';
  const look =
    variant === 'solid'
      ? 'bg-white px-5 py-2.5 text-stone-900 hover:bg-amber-100'
      : 'border border-white/15 bg-white/5 px-4 py-2 text-white hover:bg-white/10';

  return (
    <a
      href={BRAND.repoUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={`${base} ${look}`}
      aria-label={`Star ${BRAND.name} on GitHub${stars !== null ? ` (${stars} stars)` : ''}`}
    >
      <GitHubIcon />
      <Star className={`h-4 w-4 ${variant === 'solid' ? 'text-amber-500' : 'text-amber-400'}`} aria-hidden="true" />
      <span>Star</span>
      {stars !== null && (
        <span className={`rounded-full px-2 py-0.5 text-xs ${variant === 'solid' ? 'bg-stone-100' : 'bg-white/10'}`}>
          {stars}
        </span>
      )}
    </a>
  );
}
