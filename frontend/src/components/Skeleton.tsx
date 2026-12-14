export function CardSkeleton() {
  return (
    <div className="rounded-2xl bg-white border border-stone-200 p-4 space-y-3">
      <div className="h-40 w-full rounded-xl shimmer" />
      <div className="h-4 w-2/3 rounded shimmer" />
      <div className="h-3 w-1/2 rounded shimmer" />
      <div className="h-11 w-full rounded-xl shimmer" />
    </div>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl bg-white border border-stone-200 p-4 flex items-center justify-between gap-4"
        >
          <div className="space-y-2 flex-1">
            <div className="h-4 w-1/3 rounded shimmer" />
            <div className="h-3 w-1/2 rounded shimmer" />
          </div>
          <div className="h-11 w-24 rounded-xl shimmer" />
        </div>
      ))}
    </div>
  );
}
