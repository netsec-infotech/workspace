import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-center">
      <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-slate-200 shadow-xl space-y-4">
        <h2 className="text-3xl font-black text-slate-900">404</h2>
        <p className="text-sm font-semibold text-slate-700">Page Not Found</p>
        <p className="text-xs text-slate-500">The page you are looking for does not exist or has been moved.</p>
        <Link
          href="/"
          className="inline-block px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-md"
        >
          Return to Dashboard
        </Link>
      </div>
    </div>
  );
}
