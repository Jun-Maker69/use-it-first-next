// Grey placeholder shapes shown for a moment while the saved food loads, so the screen doesn't flash.
export function Skeleton({ cards = false, rows = 4 }: { cards?: boolean; rows?: number }) {
  const bar = "animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-800";
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading">
      <div className={`${bar} h-7 w-40`} />
      {cards && (
        <div className="flex gap-2">
          {[0, 1, 2].map((n) => <div key={n} className={`${bar} h-32 flex-1`} />)}
        </div>
      )}
      {Array.from({ length: rows }, (_, n) => <div key={n} className={`${bar} h-16`} />)}
    </div>
  );
}
