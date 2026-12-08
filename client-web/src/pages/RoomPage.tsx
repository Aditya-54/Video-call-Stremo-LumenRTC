import { useLocation, useNavigate, useParams } from 'react-router-dom';
import CallView from '@/features/call/CallView';

interface LocationState {
  displayName?: string;
  sessionId?: string;
}

export default function RoomPage() {
  const { roomCode } = useParams<{ roomCode: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as LocationState | null) ?? null;

  if (!roomCode) {
    navigate('/', { replace: true });
    return null;
  }

  return (
    <CallView
      roomCode={roomCode}
      displayName={state?.displayName ?? 'Guest'}
      sessionId={state?.sessionId ?? null}
      onLeave={() => navigate('/')}
    />
  );
}
