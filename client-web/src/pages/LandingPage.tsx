import { useNavigate } from 'react-router-dom';
import Hero from '@/components/Hero';

export default function LandingPage() {
  const navigate = useNavigate();

  return (
    <Hero
      onJoin={(roomCode, displayName, sessionId) => {
        navigate(`/room/${roomCode}`, { state: { displayName, sessionId } });
      }}
      onRandomMatch={() => navigate('/match')}
    />
  );
}
