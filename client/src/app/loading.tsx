export default function Loading() {
  return (
    <div className="p-6 lg:p-8 space-y-5 animate-pulse">
      <div className="h-8 w-56 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
        <div className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
        <div className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
        <div className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
      </div>
      <div className="h-80 rounded-2xl bg-slate-200/60 dark:bg-slate-800" />
    </div>
  );
}
