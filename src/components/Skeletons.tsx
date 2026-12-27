export function SkeletonBox({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`skeleton ${className}`} />;
}

export function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading dashboard" className="space-y-5">
      <div className="space-y-2">
        <SkeletonBox className="h-7 w-48" />
        <SkeletonBox className="h-4 w-64" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="card col-span-2 space-y-3 border-0! bg-linear-135! from-deep/90 to-birr/90 lg:col-span-1">
          <div className="h-3.5 w-28 rounded bg-white/20" />
          <div className="h-8 w-40 rounded bg-white/25" />
          <div className="h-3.5 w-24 rounded bg-white/20" />
        </div>
        {[0, 1, 2].map((i) => (
          <div key={i} className="card space-y-3 last:col-span-2 lg:last:col-span-1">
            <SkeletonBox className="h-3.5 w-24" />
            <SkeletonBox className="h-7 w-32" />
            <SkeletonBox className="h-3.5 w-28" />
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <SkeletonBox className="h-6 w-32" />
          <SkeletonBox className="h-9 w-32" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card flex items-center justify-between gap-3">
              <div className="space-y-2">
                <SkeletonBox className="h-4 w-28" />
                <SkeletonBox className="h-3 w-16" />
              </div>
              <SkeletonBox className="h-5 w-24" />
            </div>
          ))}
        </div>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[1.05fr_1.5fr]">
        <div className="card space-y-3">
          <SkeletonBox className="h-6 w-36" />
          <div className="grid grid-cols-3 gap-2">
            <SkeletonBox className="h-10" />
            <SkeletonBox className="h-10" />
            <SkeletonBox className="h-10" />
          </div>
          <SkeletonBox className="h-10 w-full" />
          <div className="grid grid-cols-2 gap-3">
            <SkeletonBox className="h-10" />
            <SkeletonBox className="h-10" />
          </div>
          <SkeletonBox className="h-11 w-full" />
        </div>
        <div className="card space-y-3">
          <div className="flex items-center justify-between">
            <SkeletonBox className="h-6 w-36" />
            <SkeletonBox className="h-4 w-16" />
          </div>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center justify-between gap-3 border-t border-line pt-3">
              <div className="space-y-1.5">
                <SkeletonBox className="h-4 w-40" />
                <SkeletonBox className="h-3 w-52" />
              </div>
              <SkeletonBox className="h-5 w-20" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ChartsSkeleton() {
  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <div className="card space-y-3">
        <SkeletonBox className="h-6 w-40" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-1.5">
            <div className="flex justify-between">
              <SkeletonBox className="h-4 w-24" />
              <SkeletonBox className="h-4 w-20" />
            </div>
            <SkeletonBox className="h-2.5 w-full" />
          </div>
        ))}
      </div>
      <div className="card space-y-3">
        <SkeletonBox className="h-6 w-36" />
        <div className="flex h-40 items-end gap-2 pt-4">
          {[45, 70, 55, 85, 65, 95].map((h, i) => (
            <div key={i} className="flex flex-1 items-end justify-center gap-1 h-full">
              <div className="skeleton w-1/3" style={{ height: `${h}%` }} />
              <div className="skeleton w-1/3" style={{ height: `${Math.max(20, h - 20)}%` }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function GenericPageSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="space-y-5">
      <div className="space-y-2">
        <SkeletonBox className="h-7 w-44" />
        <SkeletonBox className="h-4 w-72" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card space-y-3">
            <SkeletonBox className="h-5 w-32" />
            <SkeletonBox className="h-7 w-28" />
            <SkeletonBox className="h-4 w-40" />
            <SkeletonBox className="h-10 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ListPageSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <SkeletonBox className="h-7 w-40" />
        <SkeletonBox className="h-10 w-32" />
      </div>
      <div className="card grid grid-cols-2 gap-3 md:grid-cols-4">
        <SkeletonBox className="col-span-2 h-10" />
        <SkeletonBox className="h-10" />
        <SkeletonBox className="h-10" />
      </div>
      <div className="card space-y-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center justify-between gap-3 border-t border-line pt-3 first:border-t-0 first:pt-0">
            <div className="space-y-1.5">
              <SkeletonBox className="h-4 w-44" />
              <SkeletonBox className="h-3 w-56" />
            </div>
            <SkeletonBox className="h-5 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
