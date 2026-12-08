/** Hand-authored flat illustration (unDraw/Pinterest-style: soft blobs, flat
 * shapes, one accent gradient) depicting two people video-calling across a
 * network. Kept as inline SVG — no external image dependency, no licensing
 * concerns, and it inherits the page's own cyan/blue/purple palette instead
 * of clashing with it. */
export default function VideoCallIllustration() {
  return (
    <svg
      viewBox="0 0 520 420"
      className="w-full h-auto max-w-md mx-auto"
      role="img"
      aria-label="Illustration of two people video calling, connected across a network"
    >
      <defs>
        <linearGradient id="illus-blob" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.18" />
        </linearGradient>
        <linearGradient id="illus-signal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
        <linearGradient id="illus-screenA" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e3a8a" />
          <stop offset="100%" stopColor="#0c1a3d" />
        </linearGradient>
        <linearGradient id="illus-screenB" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4c1d95" />
          <stop offset="100%" stopColor="#1e0a3d" />
        </linearGradient>
      </defs>

      {/* backdrop blob */}
      <ellipse cx="260" cy="210" rx="230" ry="180" fill="url(#illus-blob)" />

      {/* floating decorative shapes */}
      <circle cx="70" cy="80" r="10" fill="#22d3ee" opacity="0.5" />
      <circle cx="460" cy="330" r="14" fill="#a855f7" opacity="0.4" />
      <rect x="420" y="60" width="16" height="16" rx="4" fill="#22d3ee" opacity="0.35" transform="rotate(20 428 68)" />
      <circle cx="40" cy="300" r="7" fill="#38bdf8" opacity="0.5" />

      {/* left device (laptop-ish card) */}
      <g transform="translate(48 120)">
        <rect x="0" y="0" width="150" height="180" rx="18" fill="url(#illus-screenA)" stroke="#3b82f6" strokeOpacity="0.4" />
        <circle cx="75" cy="72" r="34" fill="#60a5fa" opacity="0.9" />
        <circle cx="75" cy="60" r="14" fill="#0c1a3d" />
        <path d="M45 105 a30 26 0 0 1 60 0 z" fill="#0c1a3d" />
        <rect x="24" y="150" width="102" height="10" rx="5" fill="#3b82f6" opacity="0.5" />
        <rect x="24" y="150" width="60" height="10" rx="5" fill="#60a5fa" />
      </g>

      {/* right device */}
      <g transform="translate(322 90)">
        <rect x="0" y="0" width="150" height="180" rx="18" fill="url(#illus-screenB)" stroke="#a855f7" strokeOpacity="0.4" />
        <circle cx="75" cy="72" r="34" fill="#c084fc" opacity="0.9" />
        <circle cx="75" cy="60" r="14" fill="#1e0a3d" />
        <path d="M45 105 a30 26 0 0 1 60 0 z" fill="#1e0a3d" />
        <rect x="24" y="150" width="102" height="10" rx="5" fill="#a855f7" opacity="0.5" />
        <rect x="24" y="150" width="72" height="10" rx="5" fill="#c084fc" />
      </g>

      {/* connecting signal line */}
      <path
        d="M198 210 C 240 150, 280 260, 322 190"
        fill="none"
        stroke="url(#illus-signal)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="2 10"
      />
      <circle cx="260" cy="205" r="6" fill="#22d3ee" />
      <circle cx="260" cy="205" r="12" fill="#22d3ee" opacity="0.25" />

      {/* small wifi/signal glyph above the link */}
      <g transform="translate(244 128)" stroke="#e5e7eb" strokeWidth="2.5" strokeLinecap="round" fill="none" opacity="0.85">
        <path d="M0 14 a20 20 0 0 1 32 0" />
        <path d="M7 20 a11 11 0 0 1 18 0" />
        <circle cx="16" cy="27" r="2.5" fill="#e5e7eb" stroke="none" />
      </g>
    </svg>
  );
}
