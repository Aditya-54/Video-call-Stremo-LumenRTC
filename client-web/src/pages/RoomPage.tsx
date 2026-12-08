import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import CallView from '@/features/call/CallView';
import CallEndedScreen from '@/features/call/CallEndedScreen';
import { joinRoom } from '@/services/api';

interface LocationState {
  displayName?: string;
  sessionId?: string;
  /** True when this room came from random matchmaking (enables "Next"). */
  fromMatch?: boolean;
}

export default function RoomPage() {
  const { roomCode } = useParams<{ roomCode: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as LocationState | null) ?? null;
  const fromMatch = state?.fromMatch === true;
  const displayName = state?.displayName ?? 'Guest';

  const [ended, setEnded] = useState(false);
  // Bumped on rejoin so CallView remounts with fresh media + signaling.
  const [callKey, setCallKey] = useState(0);
  const [sessionId, setSessionId] = useState<string | null>(state?.sessionId ?? null);
  const [rejoinError, setRejoinError] = useState<string | null>(null);

  if (!roomCode) {
    navigate('/', { replace: true });
    return null;
  }

  const goHome = () => navigate('/');
  const findNext = () => navigate('/match', { state: { autoStart: true } });

  // Leaving marks us as gone on the server, so rejoining needs the REST join
  // call again before the room socket will let us back in.
  const rejoin = async () => {
    setRejoinError(null);
    try {
      const res = await joinRoom(roomCode);
      setSessionId(res.session_id ?? null);
      setCallKey((k) => k + 1);
      setEnded(false);
    } catch (err) {
      setRejoinError(err instanceof Error ? err.message : 'Could not rejoin this room.');
    }
  };

  if (ended) {
    return (
      <CallEndedScreen
        fromMatch={fromMatch}
        onRejoin={fromMatch ? undefined : () => void rejoin()}
        onNext={fromMatch ? findNext : undefined}
        onHome={goHome}
        error={rejoinError}
      />
    );
  }

  return (
    <CallView
      key={callKey}
      roomCode={roomCode}
      displayName={displayName}
      sessionId={sessionId}
      onLeave={() => setEnded(true)}
      onNext={fromMatch ? findNext : undefined}
    />
  );
}
