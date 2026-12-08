import { useId } from 'react';
import { Link } from 'react-router-dom';
import { BRAND } from '@/app/brand';

/** The LumenRTC mark: a camera lens catching a spark of light. */
export function LogoMark({ className = 'h-8 w-8' }: { className?: string }) {
  const gradientId = useId();
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FCD34D" />
          <stop offset="1" stopColor="#F97316" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${gradientId})`} />
      <circle cx="32" cy="32" r="15" fill="none" stroke="#1C1917" strokeWidth="6" />
      <circle cx="32" cy="32" r="5" fill="#1C1917" />
      <circle cx="45" cy="19" r="4" fill="#FFFBEB" />
    </svg>
  );
}

/** Mark + wordmark, linking home. */
export default function Logo({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const mark = size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  const text = size === 'lg' ? 'text-2xl' : 'text-xl';
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      aria-label={`${BRAND.name} home`}
    >
      <LogoMark className={mark} />
      <span className={`${text} font-extrabold tracking-tight text-white`}>
        Lumen<span className="font-semibold text-amber-400">RTC</span>
      </span>
    </Link>
  );
}
