import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

export function Spinner({ size = 14, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`animate-spin ${className}`}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" fill="none" opacity="0.2" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

/**
 * Indeterminate progress bar — a colored chunk slides back and forth.
 * Use this whenever a request can take a few seconds and we don't have
 * real progress numbers.
 */
export function ProgressBar({ className = '', label }: { className?: string; label?: string }) {
  return (
    <div className={className}>
      {label && <div className="text-xs text-notion-sub mb-1.5">{label}</div>}
      <div className="relative h-1 w-full overflow-hidden rounded-full bg-notion-border">
        <div className="absolute inset-y-0 w-1/3 rounded-full bg-notion-accent animate-progress-slide" />
      </div>
    </div>
  );
}

/**
 * Multi-phase progress: cycles through the given labels at fixed intervals.
 * The bar itself stays indeterminate (we can't predict server-side timing),
 * but the rotating phase text gives the user a sense of forward motion.
 */
export function PhasedProgress({
  phases,
  intervalMs = 2200,
  className = '',
}: {
  phases: string[];
  intervalMs?: number;
  className?: string;
}) {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (phases.length <= 1) return;
    const t = setInterval(() => {
      setIdx((i) => Math.min(i + 1, phases.length - 1));
    }, intervalMs);
    return () => clearInterval(t);
  }, [phases.length, intervalMs]);
  return <ProgressBar className={className} label={phases[idx]} />;
}

/** Single shimmer block — building primitive for skeleton screens. */
export function Skeleton({
  className = '',
  rounded = 'rounded-md',
}: {
  className?: string;
  rounded?: string;
}) {
  return (
    <div
      className={`${rounded} bg-notion-softbg animate-pulse ${className}`}
      aria-hidden="true"
    />
  );
}

/** Card-shaped skeleton matching VideoCard layout — used on Home / Channel / Digest. */
export function VideoCardSkeleton() {
  return (
    <div className="rounded-xl overflow-hidden border border-notion-border bg-white">
      <Skeleton className="aspect-video w-full" rounded="rounded-none" />
      <div className="p-3.5 space-y-2">
        <Skeleton className="h-4 w-[90%]" />
        <Skeleton className="h-4 w-[70%]" />
        <div className="flex gap-2 pt-1">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3 w-12 ml-auto" />
        </div>
      </div>
    </div>
  );
}

/** Page-level grid of card skeletons. */
export function VideoGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {Array.from({ length: count }, (_, i) => (
        <VideoCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** Generic page header + body skeleton — used on detail pages. */
export function PageSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="p-6 space-y-4" role="status" aria-label={t('common.loading') ?? undefined}>
      <Skeleton className="h-7 w-1/3" />
      <Skeleton className="h-4 w-2/3" />
      <ProgressBar className="max-w-md" />
      <div className="pt-4">
        <VideoGridSkeleton count={3} />
      </div>
    </div>
  );
}
