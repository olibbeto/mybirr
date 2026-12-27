import { ChartsSkeleton, SkeletonBox } from '@/components/Skeletons';

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading reports" className="space-y-5">
      <SkeletonBox className="h-7 w-44" />
      <ChartsSkeleton />
    </div>
  );
}
