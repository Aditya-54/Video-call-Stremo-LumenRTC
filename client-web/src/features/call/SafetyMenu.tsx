import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, EyeOff, Eye, Flag, ShieldAlert, ShieldOff, X } from 'lucide-react';
import { blockSessionPeer, reportSession, type ReportReason } from '@/services/api';

/** Reasons offered in the report menu. `sensitive` ones also blur the other
 * person's video straight away so you stop seeing it while the report goes in. */
const REPORT_REASONS: { id: ReportReason; label: string; sensitive: boolean }[] = [
  { id: 'nudity', label: 'Nudity or sexual content', sensitive: true },
  { id: 'sensitive', label: 'Violent, graphic or disturbing content', sensitive: true },
  { id: 'underage', label: 'Appears to be under 18', sensitive: true },
  { id: 'harassment', label: 'Harassment, hate or threats', sensitive: false },
  { id: 'spam', label: 'Spam, scam or advertising', sensitive: false },
  { id: 'other', label: 'Something else', sensitive: false },
];

interface SafetyMenuProps {
  /** Session of the current call; report/block need it (null until the
   * other person has joined). */
  sessionId: string | null;
  remoteBlurred: boolean;
  onSetRemoteBlurred: (blurred: boolean) => void;
  /** Called after a successful block: leave the call. */
  onBlocked: () => void;
}

type View = 'menu' | 'report' | 'confirm-block';

/** Shield button in the call bar that opens Report / Block / Blur. */
export default function SafetyMenu({ sessionId, remoteBlurred, onSetRemoteBlurred, onBlocked }: SafetyMenuProps) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>('menu');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const toggle = () => {
    setView('menu');
    setOpen((v) => !v);
  };

  const submitReport = async (reason: (typeof REPORT_REASONS)[number]) => {
    if (!sessionId) return;
    if (reason.sensitive) onSetRemoteBlurred(true);
    setBusy(true);
    try {
      await reportSession(sessionId, reason.id);
      setNotice({
        tone: 'ok',
        text: reason.sensitive
          ? 'Report sent. Their video is blurred. You can also block them.'
          : 'Report sent. Thanks for keeping the community safe.',
      });
      setView(reason.sensitive ? 'confirm-block' : 'menu');
      if (!reason.sensitive) setOpen(false);
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Could not send the report.' });
    } finally {
      setBusy(false);
    }
  };

  const block = async () => {
    if (!sessionId) return;
    setBusy(true);
    try {
      await blockSessionPeer(sessionId);
      setOpen(false);
      onBlocked();
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Could not block this person.' });
    } finally {
      setBusy(false);
    }
  };

  const noPeer = !sessionId;
  const itemClass =
    'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-gray-100 transition-colors hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400';

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Safety: report, block or blur"
        title="Safety"
        className={`p-3 sm:p-4 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
          open ? 'bg-amber-600 hover:bg-amber-700' : 'bg-gray-700 hover:bg-gray-600'
        }`}
      >
        <ShieldAlert className="text-white" aria-hidden="true" />
      </button>

      {notice && !open && (
        <div
          role="status"
          className={`absolute bottom-full left-1/2 mb-3 w-72 -translate-x-1/2 rounded-lg border px-3 py-2 text-sm shadow-xl ${
            notice.tone === 'ok'
              ? 'border-green-500/40 bg-gray-900 text-green-200'
              : 'border-red-500/40 bg-gray-900 text-red-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-1/2 z-30 mb-3 w-80 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl border border-gray-700 bg-gray-900 p-2 shadow-2xl"
        >
          <div className="flex items-center justify-between px-2 pb-2 pt-1">
            {view !== 'menu' ? (
              <button
                type="button"
                onClick={() => setView('menu')}
                className="flex items-center gap-1 text-xs text-gray-400 hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Back
              </button>
            ) : (
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">Safety</span>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close safety menu"
              className="rounded p-1 text-gray-400 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {notice && (
            <p
              role="status"
              className={`mx-2 mb-2 rounded-lg px-3 py-2 text-xs ${
                notice.tone === 'ok' ? 'bg-green-500/10 text-green-200' : 'bg-red-500/10 text-red-200'
              }`}
            >
              {notice.text}
            </p>
          )}

          {view === 'menu' && (
            <>
              <button
                type="button"
                role="menuitem"
                className={itemClass}
                onClick={() => onSetRemoteBlurred(!remoteBlurred)}
              >
                {remoteBlurred ? (
                  <Eye className="h-4 w-4 text-gray-300" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-4 w-4 text-gray-300" aria-hidden="true" />
                )}
                {remoteBlurred ? 'Show their video' : 'Blur their video'}
              </button>
              <button
                type="button"
                role="menuitem"
                className={itemClass}
                disabled={noPeer || busy}
                onClick={() => setView('report')}
              >
                <Flag className="h-4 w-4 text-amber-400" aria-hidden="true" />
                Report
              </button>
              <button
                type="button"
                role="menuitem"
                className={itemClass}
                disabled={noPeer || busy}
                onClick={() => setView('confirm-block')}
              >
                <ShieldOff className="h-4 w-4 text-red-400" aria-hidden="true" />
                Block and leave
              </button>
              {noPeer && (
                <p className="px-3 pb-1 pt-2 text-xs text-gray-500">Report and block are available once someone joins.</p>
              )}
            </>
          )}

          {view === 'report' && (
            <>
              <p className="px-3 pb-2 text-sm text-gray-300">What's wrong?</p>
              {REPORT_REASONS.map((reason) => (
                <button
                  key={reason.id}
                  type="button"
                  role="menuitem"
                  className={itemClass}
                  disabled={busy}
                  onClick={() => void submitReport(reason)}
                >
                  {reason.label}
                </button>
              ))}
              <p className="px-3 pb-1 pt-2 text-xs text-gray-500">
                Sensitive-content reports blur their video right away.
              </p>
            </>
          )}

          {view === 'confirm-block' && (
            <div className="px-3 pb-2">
              <p className="mb-1 text-sm font-semibold text-white">Block this person?</p>
              <p className="mb-4 text-xs text-gray-400">
                You'll leave the call and won't be matched with them again.
              </p>
              <button
                type="button"
                onClick={() => void block()}
                disabled={busy}
                className="w-full rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
              >
                Block and leave
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
