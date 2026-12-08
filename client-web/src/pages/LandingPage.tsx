import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  EyeOff,
  Flag,
  Gauge,
  Lock,
  MousePointerClick,
  ShieldCheck,
  SkipForward,
  Sparkles,
  UserRound,
  Users,
  Video,
  Zap,
} from 'lucide-react';
import { BRAND } from '@/app/brand';
import { SiteFooter, SiteHeader } from '@/components/brand/SiteChrome';
import ServerStatusNote from '@/components/brand/ServerStatusNote';
import GitHubStar, { GitHubIcon } from '@/components/brand/GitHubStar';
import CreateJoinRoom from '@/features/rooms/CreateJoinRoom';

const FEATURES = [
  {
    icon: Zap,
    title: 'One-click matching',
    body: 'No account, no profile. Press start and you are face to face with someone new in seconds.',
  },
  {
    icon: SkipForward,
    title: 'Next, done right',
    body: 'Skip with one tap. Matching prefers someone new, so you don’t land on the same person again.',
  },
  {
    icon: Gauge,
    title: 'Adaptive quality',
    body: 'A quality engine reads your connection every second and tunes resolution and bitrate to keep video smooth.',
  },
  {
    icon: ShieldCheck,
    title: 'Safety built in',
    body: 'Report, block and leave in two taps. Sensitive-content reports blur their video instantly.',
  },
  {
    icon: Lock,
    title: 'Peer-to-peer & encrypted',
    body: 'Video flows directly between you and them over DTLS-SRTP. Our servers never see or record it.',
  },
  {
    icon: Users,
    title: 'Private rooms',
    body: 'Want a friend instead of a stranger? Create a room and share the code.',
  },
  {
    icon: EyeOff,
    title: 'Hide yourself',
    body: 'A Meet-style layout with a floating self view you can hide anytime, plus mic and camera controls.',
  },
  {
    icon: Activity,
    title: 'Live diagnostics',
    body: 'See latency, jitter, packet loss and quality in real time, and why the video is being limited.',
  },
];

const STEPS = [
  { icon: MousePointerClick, title: 'Press start', body: 'Confirm you are 18+ and allow your camera.' },
  { icon: Sparkles, title: 'Get matched', body: 'We pair you with someone else who is looking right now.' },
  { icon: SkipForward, title: 'Talk or skip', body: 'Hit Next anytime, or report and block if something is off.' },
];

const fadeUp = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.6 },
};

export default function LandingPage() {
  const navigate = useNavigate();
  const startChat = () => navigate('/match');
  const scrollToPrivate = () => document.getElementById('private-room')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-stone-950 text-white selection:bg-amber-400/30">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[42rem] bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.18),transparent_65%)]"
        aria-hidden="true"
      />
      <SiteHeader />

      {/* Hero */}
      <main>
        <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-8 md:grid-cols-2 md:pt-16">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
            <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-4 py-1.5 text-sm font-medium text-amber-300">
              <Video className="h-4 w-4" aria-hidden="true" />
              Random video chat · No sign-up
            </span>
            <h1 className="mb-5 text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Talk to strangers,{' '}
              <span className="bg-gradient-to-r from-amber-300 to-orange-500 bg-clip-text text-transparent">
                face to face.
              </span>
            </h1>
            <p className="mb-8 max-w-lg text-lg leading-relaxed text-stone-300">{BRAND.description}</p>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={startChat}
                className="group inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-8 py-4 text-lg font-bold text-stone-950 shadow-[0_0_40px_rgba(251,146,60,0.35)] transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              >
                Start video chat
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={scrollToPrivate}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-4 font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <Users className="h-5 w-5" aria-hidden="true" />
                Private room
              </button>
            </div>
            <ServerStatusNote />
            <p className="mt-4 text-sm text-stone-500">18+ only. Be kind: every call has report and block.</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.15 }}
          >
            <CallPreview />
          </motion.div>
        </section>

        {/* Features */}
        <section className="relative z-10 border-t border-white/5 bg-stone-900/40 py-20">
          <div className="mx-auto max-w-6xl px-5">
            <motion.div {...fadeUp} className="mb-12 text-center">
              <h2 className="mb-3 text-3xl font-bold sm:text-4xl">More than a random chat</h2>
              <p className="mx-auto max-w-2xl text-stone-400">
                The simplicity of one-click video chat, with the features modern calls deserve.
              </p>
            </motion.div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map(({ icon: Icon, title, body }, i) => (
                <motion.div
                  key={title}
                  {...fadeUp}
                  transition={{ duration: 0.5, delay: (i % 4) * 0.06 }}
                  className="rounded-2xl border border-white/10 bg-stone-900/70 p-5 transition-colors hover:border-amber-400/40"
                >
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mb-1.5 font-semibold">{title}</h3>
                  <p className="text-sm leading-relaxed text-stone-400">{body}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="relative z-10 py-20">
          <div className="mx-auto max-w-5xl px-5">
            <motion.h2 {...fadeUp} className="mb-12 text-center text-3xl font-bold sm:text-4xl">
              How it works
            </motion.h2>
            <ol className="grid gap-6 md:grid-cols-3">
              {STEPS.map(({ icon: Icon, title, body }, i) => (
                <motion.li key={title} {...fadeUp} className="relative rounded-2xl border border-white/10 p-6 text-center">
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-stone-950">
                    {i + 1}
                  </span>
                  <Icon className="mx-auto mb-3 h-7 w-7 text-amber-300" aria-hidden="true" />
                  <h3 className="mb-1 font-semibold">{title}</h3>
                  <p className="text-sm text-stone-400">{body}</p>
                </motion.li>
              ))}
            </ol>
            <div className="mt-10 text-center">
              <button
                type="button"
                onClick={startChat}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-7 py-3.5 font-bold text-stone-950 transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              >
                Start video chat
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        {/* Private room */}
        <section id="private-room" className="relative z-10 scroll-mt-8 border-t border-white/5 bg-stone-900/40 py-20">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 md:grid-cols-2">
            <motion.div {...fadeUp}>
              <h2 className="mb-3 text-3xl font-bold sm:text-4xl">Call a friend instead</h2>
              <p className="mb-6 text-stone-400">
                Create a private room and share its code, or enter a code you were sent. Only people with the code can
                join, and the room closes on its own after a while.
              </p>
              <ul className="space-y-2 text-sm text-stone-300">
                <li className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-amber-300" aria-hidden="true" /> Two people, direct and encrypted
                </li>
                <li className="flex items-center gap-2">
                  <Flag className="h-4 w-4 text-amber-300" aria-hidden="true" /> Same safety tools as random chat
                </li>
              </ul>
            </motion.div>
            <motion.div {...fadeUp}>
              <CreateJoinRoom
                isEmbedded
                onJoined={(roomCode, displayName, sessionId) =>
                  navigate(`/room/${roomCode}`, { state: { displayName, sessionId } })
                }
              />
            </motion.div>
          </div>
        </section>

        {/* Developer */}
        <section className="relative z-10 py-20">
          <motion.div
            {...fadeUp}
            className="mx-auto flex max-w-3xl flex-col items-center gap-6 rounded-3xl border border-amber-400/20 bg-gradient-to-b from-amber-400/10 to-transparent px-6 py-12 text-center"
          >
            <img
              src={`${BRAND.githubProfileUrl}.png?size=160`}
              alt={`@${BRAND.githubHandle} on GitHub`}
              width={80}
              height={80}
              className="h-20 w-20 rounded-full border-2 border-amber-400/60 bg-stone-800"
              loading="lazy"
            />
            <div>
              <p className="mb-1 text-sm uppercase tracking-wider text-amber-300">Open source</p>
              <h2 className="mb-2 text-2xl font-bold sm:text-3xl">
                Built by{' '}
                <a
                  href={BRAND.githubProfileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-amber-300 underline-offset-4 hover:underline"
                >
                  @{BRAND.githubHandle}
                </a>
              </h2>
              <p className="mx-auto max-w-md text-stone-400">
                {BRAND.name} is open source. If you like it, a star on GitHub helps a lot, and issues and pull requests
                are welcome.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <GitHubStar variant="solid" />
              <a
                href={BRAND.githubProfileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <GitHubIcon />
                Follow @{BRAND.githubHandle}
              </a>
            </div>
          </motion.div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

/** Decorative mock of a call: stranger on stage, you in the corner. */
function CallPreview() {
  return (
    <div className="relative mx-auto w-full max-w-lg" aria-hidden="true">
      <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-tr from-orange-500/20 to-amber-300/10 blur-2xl" />
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-stone-800 to-stone-900 shadow-2xl">
        <div className="absolute inset-0 flex items-end justify-center">
          <div className="mb-[-12%] flex h-3/4 w-1/2 flex-col items-center">
            <div className="h-24 w-24 rounded-full bg-gradient-to-b from-amber-200/80 to-orange-300/60 sm:h-28 sm:w-28" />
            <div className="mt-3 h-full w-full rounded-t-[45%] bg-gradient-to-b from-orange-400/50 to-orange-500/20" />
          </div>
        </div>

        <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-black/50 px-3 py-1.5 text-xs font-medium backdrop-blur-md">
          <span className="h-2 w-2 animate-pulse rounded-full bg-green-400" />
          Connected
        </div>
        <div className="absolute right-4 top-4 rounded-full bg-black/50 px-3 py-1.5 font-mono text-xs text-green-300 backdrop-blur-md">
          720p · STABLE
        </div>

        <div className="absolute bottom-16 right-4 flex aspect-video w-28 items-center justify-center rounded-xl border border-white/15 bg-stone-700 shadow-xl sm:w-36">
          <UserRound className="h-8 w-8 text-stone-400" />
          <span className="absolute bottom-1 left-2 text-[10px] font-semibold">You</span>
        </div>

        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
          {['bg-stone-700', 'bg-red-600', 'bg-stone-700'].map((c, i) => (
            <span key={i} className={`h-9 w-9 rounded-full ${c}`} />
          ))}
          <span className="flex items-center gap-1 rounded-full bg-amber-400 px-3 text-xs font-bold text-stone-950">
            <SkipForward className="h-3.5 w-3.5" /> Next
          </span>
        </div>
      </div>
    </div>
  );
}
