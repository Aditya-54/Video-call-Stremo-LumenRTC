import { useState, type FormEvent } from 'react';
import { Video, Users, ArrowRight, Plus, Hash, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { twMerge } from 'tailwind-merge';
import { useAuth } from '@/hooks/useAuth';
import { createRoom, joinRoom } from '@/services/api';

interface CreateJoinRoomProps {
  onJoined: (roomCode: string, displayName: string, sessionId: string | null) => void;
  isEmbedded?: boolean;
}

/** Private-room create/join flow. Rewired from the legacy Lobby.jsx to call
 * the real REST endpoints (`POST /api/rooms/`, `POST /api/rooms/{code}/join/`)
 * instead of generating a client-side room code — guests are authenticated
 * transparently on first use via `POST /api/auth/guest/`. */
export default function CreateJoinRoom({ onJoined, isEmbedded = false }: CreateJoinRoomProps) {
  const [activeTab, setActiveTab] = useState<'join' | 'create'>('join');
  const [displayName, setDisplayName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { isAuthenticated, continueAsGuest } = useAuth();

  async function ensureAuthenticated(): Promise<boolean> {
    if (isAuthenticated) return true;
    const user = await continueAsGuest();
    return user !== null;
  }

  async function handleJoinSubmit(e: FormEvent) {
    e.preventDefault();
    if (!displayName || !roomCode) return;
    setIsSubmitting(true);
    setError(null);
    try {
      if (!(await ensureAuthenticated())) throw new Error('Could not start a session.');
      const res = await joinRoom(roomCode.trim().toUpperCase());
      onJoined(res.room_code, displayName, res.session_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join that room.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    if (!displayName) return;
    setIsSubmitting(true);
    setError(null);
    try {
      if (!(await ensureAuthenticated())) throw new Error('Could not start a session.');
      const room = await createRoom();
      // Creator is alone until someone else joins — no session exists yet
      // (see docs/protocol-contract.md); CallView picks it up later via
      // useWebRTC's sessionIdFromPeer once the second participant arrives.
      onJoined(room.room_code, displayName, null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create a room.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className={clsx(
        'flex flex-col items-center justify-center p-4 transition-all w-full',
        !isEmbedded && 'min-h-screen bg-stone-950 text-white',
      )}
    >
      <div
        className={twMerge(
          'bg-stone-900 rounded-2xl w-full max-w-md border border-white/10 overflow-hidden',
          !isEmbedded && 'shadow-2xl',
          isEmbedded && 'bg-stone-900/80 backdrop-blur-xl shadow-[0_0_50px_rgba(0,0,0,0.5)]',
        )}
      >
        <div className="flex border-b border-white/10 bg-stone-800/40" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'join'}
            onClick={() => setActiveTab('join')}
            className={clsx(
              'flex-1 py-4 text-sm font-semibold transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400',
              activeTab === 'join'
                ? 'bg-white/5 text-white border-b-2 border-amber-400'
                : 'text-stone-400 hover:text-white hover:bg-white/5',
            )}
          >
            <Hash className="w-4 h-4" aria-hidden="true" />
            Join Room
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'create'}
            onClick={() => setActiveTab('create')}
            className={clsx(
              'flex-1 py-4 text-sm font-semibold transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400',
              activeTab === 'create'
                ? 'bg-white/5 text-white border-b-2 border-amber-400'
                : 'text-stone-400 hover:text-white hover:bg-white/5',
            )}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Create Room
          </button>
        </div>

        <div className="p-8">
          <div className="flex items-center justify-center mb-8">
            <div
              className={clsx(
                'p-3 rounded-full mr-3 shadow-lg transition-colors',
                'bg-gradient-to-br from-amber-400 to-orange-500 shadow-orange-500/20',
              )}
            >
              <Video className="w-8 h-8 text-stone-950" aria-hidden="true" />
            </div>
            <h1 className="text-3xl font-bold text-white">{activeTab === 'join' ? 'Join a room' : 'New room'}</h1>
          </div>

          {error && (
            <div role="alert" className="mb-4 text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {activeTab === 'join' ? (
            <form onSubmit={handleJoinSubmit} className="space-y-6">
              <div>
                <label htmlFor="join-name" className="block text-xs font-medium text-stone-400 mb-1 uppercase tracking-wider">
                  Display Name
                </label>
                <div className="relative">
                  <Users className="absolute left-3 top-3 w-5 h-5 text-stone-500" aria-hidden="true" />
                  <input
                    id="join-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full pl-10 pr-4 py-3 bg-stone-950/60 border border-white/10 rounded-lg focus:ring-2 focus:ring-amber-400 focus:border-transparent outline-none transition-all text-white placeholder-stone-600"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="join-code" className="block text-xs font-medium text-stone-400 mb-1 uppercase tracking-wider">
                  Room Code
                </label>
                <div className="relative">
                  <Hash className="absolute left-3 top-3 w-5 h-5 text-stone-500" aria-hidden="true" />
                  <input
                    id="join-code"
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value)}
                    placeholder="e.g. FZA43YDQ"
                    className="w-full pl-10 pr-4 py-3 bg-stone-950/60 border border-white/10 rounded-lg focus:ring-2 focus:ring-amber-400 focus:border-transparent outline-none transition-all text-white placeholder-stone-600"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center py-3 px-4 bg-gradient-to-r from-amber-400 to-orange-500 disabled:opacity-60 rounded-lg font-bold text-lg transition-transform transform hover:scale-[1.02] shadow-lg text-stone-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              >
                {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : (
                  <>
                    Join Now
                    <ArrowRight className="ml-2 w-5 h-5" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleCreateSubmit} className="space-y-6">
              <div>
                <label htmlFor="create-name" className="block text-xs font-medium text-stone-400 mb-1 uppercase tracking-wider">
                  Your Name
                </label>
                <div className="relative">
                  <Users className="absolute left-3 top-3 w-5 h-5 text-stone-500" aria-hidden="true" />
                  <input
                    id="create-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full pl-10 pr-4 py-3 bg-stone-950/60 border border-white/10 rounded-lg focus:ring-2 focus:ring-amber-400 focus:border-transparent outline-none transition-all text-white placeholder-stone-600"
                    required
                  />
                </div>
              </div>

              <div className="p-4 bg-stone-950/60 rounded-lg border border-white/10 text-center">
                <p className="text-stone-400 text-sm mb-1">A secure room code will be generated for you.</p>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center py-3 px-4 bg-gradient-to-r from-amber-400 to-orange-500 disabled:opacity-60 rounded-lg font-bold text-lg transition-transform transform hover:scale-[1.02] shadow-lg text-stone-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              >
                {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : (
                  <>
                    Create room
                    <ArrowRight className="ml-2 w-5 h-5" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
