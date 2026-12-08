import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="text-4xl font-bold">Page not found</h1>
      <p className="text-gray-400">The page you're looking for doesn't exist.</p>
      <Link
        to="/"
        className="mt-4 px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-full font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
      >
        Back home
      </Link>
    </div>
  );
}
