import { useLocation, useNavigate } from 'react-router-dom';
import MatchmakingView from '@/features/matchmaking/MatchmakingView';

export default function MatchPage() {
  const navigate = useNavigate();
  const location = useLocation();
  // Set by the "Next" button so searching starts without another click.
  const autoStart = (location.state as { autoStart?: boolean } | null)?.autoStart === true;

  return (
    <MatchmakingView
      autoStart={autoStart}
      onMatched={(roomCode, sessionId) =>
        navigate(`/room/${roomCode}`, { state: { displayName: 'Guest', sessionId, fromMatch: true } })
      }
    />
  );
}
