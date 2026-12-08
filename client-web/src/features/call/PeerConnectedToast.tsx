import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';

interface PeerConnectedToastProps {
  show: boolean;
}

/** A brief, prominent "you're connected" moment the instant the call
 * connects — the persistent ConnectionBanner keeps showing "Connected"
 * afterwards, but this is the attention-grabbing beat (Omegle-style
 * "Stranger has connected") that makes the moment felt, not just logged. */
export default function PeerConnectedToast({ show }: PeerConnectedToastProps) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: -16, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -16, scale: 0.95 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          role="status"
          aria-live="polite"
          className="absolute top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-5 py-2.5 rounded-full bg-green-500/15 border border-green-400/40 text-green-200 text-sm font-semibold backdrop-blur-md shadow-[0_0_30px_rgba(74,222,128,0.25)]"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span>You're connected — say hi!</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
