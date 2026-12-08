import { useNavigate } from 'react-router-dom';
import MatchmakingView from '@/features/matchmaking/MatchmakingView';

export default function MatchPage() {
  const navigate = useNavigate();

  return (
    <MatchmakingView
      onMatched={(roomCode, sessionId) =>
        navigate(`/room/${roomCode}`, { state: { displayName: 'Guest', sessionId } })
      }
    />
  );
}
