import { motion } from 'framer-motion';
import { ArrowDown, Globe, Shield, Satellite, Radio, Lock, Video, ChevronRight, Server, Gauge, Activity } from 'lucide-react';
import CreateJoinRoom from '@/features/rooms/CreateJoinRoom';
import VideoCallIllustration from './VideoCallIllustration';

interface HeroProps {
  onJoin: (roomCode: string, displayName: string, sessionId: string | null) => void;
  onRandomMatch: () => void;
}

/** Landing page marketing content. The legacy "Hardware-Accelerated AI" /
 * GPU-upscaling copy and the .exe download link have been removed entirely
 * — this product is browser-native and depends on no local GPU/Python
 * runtime. The real differentiator (the application-level Adaptive QoE
 * engine) is described honestly: it reads WebRTC's own stats and adapts
 * bitrate/resolution/framerate on top of, not instead of, the browser's
 * built-in congestion control. */
export default function Hero({ onJoin, onRandomMatch }: HeroProps) {
  const scrollToAbout = () => {
    document.getElementById('about-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="relative w-full overflow-x-hidden bg-gray-950 text-white selection:bg-cyan-500/30">
      <div className="fixed inset-0 z-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-900 via-gray-950 to-black opacity-80" />
      <BackgroundElements />

      <div className="relative z-10 min-h-screen flex flex-col justify-center px-4 py-16 max-w-7xl mx-auto w-full">
        <div className="grid md:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* Left: pitch + illustration */}
          <div className="text-center md:text-left">
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1 }} className="mb-6">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-sm font-semibold">
                <Satellite className="w-4 h-4" aria-hidden="true" />
                <span>Browser-Native WebRTC, Adaptive by Design</span>
              </div>
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.2 }}>
              <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight mb-4 leading-tight drop-shadow-2xl">
                Video Chats, <br className="hidden md:block" />
                <span className="bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-blue-600">Never Lost.</span>
              </h1>
              <p className="text-base sm:text-lg text-gray-300 max-w-lg mx-auto md:mx-0 leading-relaxed font-light mb-4">
                An adaptive quality-of-experience engine watches your connection in real time and quietly adjusts, so
                you stay talking instead of staring at a frozen frame.
              </p>
              <button
                type="button"
                onClick={scrollToAbout}
                className="hidden md:inline-flex text-gray-500 hover:text-white text-sm font-medium items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400 rounded-full px-3 py-1.5 -ml-3"
              >
                How it works
                <ArrowDown className="w-4 h-4" aria-hidden="true" />
              </button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.8, delay: 0.4 }}
              className="mt-4 hidden sm:block"
            >
              <VideoCallIllustration />
            </motion.div>
          </div>

          {/* Right: the actual entry point — always visible, no scrolling required */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.35 }}
            className="w-full flex flex-col items-center gap-6"
          >
            <CreateJoinRoom onJoined={onJoin} isEmbedded />

            <div className="flex items-center gap-4 w-full max-w-md text-gray-600 text-xs font-semibold uppercase tracking-wider">
              <div className="flex-1 h-px bg-gray-700" />
              or
              <div className="flex-1 h-px bg-gray-700" />
            </div>

            <button
              type="button"
              onClick={onRandomMatch}
              className="group px-8 py-4 bg-purple-600 hover:bg-purple-700 rounded-full transition-all transform hover:scale-105 text-white font-semibold text-lg shadow-[0_0_25px_rgba(147,51,234,0.35)] flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300"
            >
              Meet Someone New
              <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
            </button>
            <p className="text-sm text-gray-500 -mt-2">Get matched instantly with a stranger, Omegle-style.</p>

            <button
              type="button"
              onClick={scrollToAbout}
              className="md:hidden text-gray-500 hover:text-white text-sm font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400 rounded-full px-3 py-1.5"
            >
              How it works
              <ArrowDown className="w-4 h-4" aria-hidden="true" />
            </button>
          </motion.div>
        </div>
      </div>

      <div id="about-section" className="relative z-10 py-24 md:py-32 bg-black/40 backdrop-blur-sm border-t border-gray-800">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-24">
            <h2 className="text-3xl md:text-5xl font-bold mb-6">Built Different.</h2>
            <p className="text-gray-400 max-w-2xl mx-auto text-lg">
              Most video apps either ignore network trouble or reimplement congestion control from scratch. We do
              neither: we let the browser's WebRTC stack do what it already does well, and layer a small,
              transparent controller on top that watches and adapts.
            </p>
          </div>

          <div className="flex flex-col md:flex-row items-center gap-16 mb-32">
            <div className="flex-1">
              <div className="w-16 h-16 bg-cyan-500/20 rounded-2xl flex items-center justify-center mb-6 border border-cyan-500/50">
                <Gauge className="w-8 h-8 text-cyan-400" aria-hidden="true" />
              </div>
              <h3 className="text-3xl font-bold mb-4">Adaptive QoE Engine</h3>
              <p className="text-gray-300 text-lg leading-relaxed mb-6">
                An application-level controller reads your connection's real stats — round-trip time, jitter, packet
                loss, framerate — every second, smooths out noise, and scores the call's quality of experience.
              </p>
              <ul className="space-y-3 text-gray-400">
                <li className="flex items-center gap-3">
                  <Activity className="w-5 h-5 text-cyan-400" aria-hidden="true" />
                  <span>Hysteresis-based, not jumpy — quick to protect the call, cautious to restore quality.</span>
                </li>
                <li className="flex items-center gap-3">
                  <Activity className="w-5 h-5 text-cyan-400" aria-hidden="true" />
                  <span>Works with the browser's built-in congestion control, never against it.</span>
                </li>
              </ul>
            </div>
            <div className="flex-1 relative">
              <div className="absolute inset-0 bg-gradient-to-r from-cyan-500 to-blue-600 blur-3xl opacity-20" />
              <div className="relative bg-gray-900 border border-gray-700 rounded-2xl p-6 shadow-2xl">
                <div className="flex justify-between items-center mb-4 border-b border-gray-700 pb-4">
                  <span className="text-xs font-mono text-gray-500">QOE_ENGINE</span>
                  <span className="text-xs font-mono text-green-400">STATE: STABLE</span>
                </div>
                <div className="space-y-4 font-mono text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Quality profile</span>
                    <span className="text-blue-400">P3 · 720p/30fps</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">QoE score</span>
                    <span className="text-green-400">0.93</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Packet loss</span>
                    <span className="text-gray-300">0.4%</span>
                  </div>
                  <div className="h-2 bg-gray-800 rounded-full overflow-hidden mt-4">
                    <div className="h-full w-[93%] bg-cyan-500" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col md:flex-row-reverse items-center gap-16">
            <div className="flex-1">
              <div className="w-16 h-16 bg-green-500/20 rounded-2xl flex items-center justify-center mb-6 border border-green-500/50">
                <Lock className="w-8 h-8 text-green-400" aria-hidden="true" />
              </div>
              <h3 className="text-3xl font-bold mb-4">True Peer-to-Peer Privacy</h3>
              <p className="text-gray-300 text-lg leading-relaxed mb-6">
                We don't have servers that watch you. LumenRTC connects you <strong>directly</strong> to the other
                person. Your video data flows from your device to theirs, encrypted and untouched — our backend only
                handles signaling, matchmaking, and moderation, never the media itself.
              </p>
              <ul className="space-y-3 text-gray-400">
                <li className="flex items-center gap-3">
                  <Shield className="w-5 h-5 text-green-400" aria-hidden="true" />
                  <span>End-to-End Encryption (DTLS-SRTP).</span>
                </li>
                <li className="flex items-center gap-3">
                  <Server className="w-5 h-5 text-red-400" aria-hidden="true" />
                  <span>No middleman recording servers.</span>
                </li>
                <li className="flex items-center gap-3">
                  <Globe className="w-5 h-5 text-blue-400" aria-hidden="true" />
                  <span>TURN relay only as a connectivity fallback, with short-lived credentials.</span>
                </li>
              </ul>
            </div>
            <div className="flex-1 relative">
              <div className="aspect-square max-w-md mx-auto relative">
                <div className="absolute inset-0 border-2 border-dashed border-gray-700 rounded-full animate-[spin_60s_linear_infinite]" />
                <div className="absolute inset-10 border border-gray-600 rounded-full" />

                <div className="absolute top-1/2 left-0 transform -translate-x-1/2 -translate-y-1/2 bg-gray-900 border border-blue-500 p-4 rounded-xl shadow-[0_0_20px_rgba(59,130,246,0.5)]">
                  <div className="text-center">
                    <div className="text-xs text-gray-400 mb-1">YOU</div>
                    <Video className="w-6 h-6 text-blue-400 mx-auto" aria-hidden="true" />
                  </div>
                </div>

                <div className="absolute top-1/2 right-0 transform translate-x-1/2 -translate-y-1/2 bg-gray-900 border border-purple-500 p-4 rounded-xl shadow-[0_0_20px_rgba(168,85,247,0.5)]">
                  <div className="text-center">
                    <div className="text-xs text-gray-400 mb-1">PEER</div>
                    <Video className="w-6 h-6 text-purple-400 mx-auto" aria-hidden="true" />
                  </div>
                </div>

                <div className="absolute top-1/2 left-10 right-10 h-1 bg-gradient-to-r from-blue-500 via-white to-purple-500 transform -translate-y-1/2 shadow-[0_0_15px_rgba(255,255,255,0.5)]" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <footer className="relative z-10 py-10 text-center text-gray-600 text-sm border-t border-gray-800 bg-black/20">
        © 2026 LumenRTC Project.
      </footer>
    </div>
  );
}

function BackgroundElements() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none fixed">
      <motion.div
        animate={{ x: [0, 100, 0], y: [0, -50, 0], rotate: 360 }}
        transition={{ duration: 60, repeat: Infinity, ease: 'linear' }}
        className="absolute top-10 right-10 opacity-10"
      >
        <Satellite className="w-48 h-48 text-blue-400" aria-hidden="true" />
      </motion.div>

      <motion.div
        animate={{ opacity: [0.05, 0.1, 0.05] }}
        transition={{ duration: 10, repeat: Infinity }}
        className="absolute bottom-20 left-20 text-purple-900"
      >
        <Radio className="w-96 h-96 opacity-20" aria-hidden="true" />
      </motion.div>
    </div>
  );
}
