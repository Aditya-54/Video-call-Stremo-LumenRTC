import { Link } from 'react-router-dom';
import { LogoMark } from '@/components/brand/Logo';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-stone-950 text-white flex flex-col items-center justify-center gap-4 p-4 text-center">
      <LogoMark className="h-14 w-14" />
      <h1 className="text-4xl font-bold">Page not found</h1>
      <p className="text-stone-400">The page you're looking for doesn't exist.</p>
      <Link
        to="/"
        className="mt-4 px-6 py-3 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 font-bold text-stone-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
      >
        Back home
      </Link>
    </div>
  );
}
