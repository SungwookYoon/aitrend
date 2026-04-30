import type { DetailSection } from '../../api/client';
import { useActiveIndex, useSeekToIndex } from '../../hooks/useActiveIndex';

export function DetailsSection({
  details,
  videoId,
}: {
  details: DetailSection[];
  videoId?: string;
}) {
  const activeIdx = useActiveIndex(details.length, videoId);
  const seek = useSeekToIndex(details.length, videoId);
  if (!details.length) return null;
  return (
    <div className="space-y-4">
      {details.map((d, i) => {
        const active = i === activeIdx;
        return (
          <article
            key={d.n}
            id={`detail-${d.n}`}
            onClick={() => seek(i)}
            title="클릭하여 영상 해당 부분으로 이동"
            className={`rounded-md p-4 transition-all duration-300 cursor-pointer hover:bg-notion-hover/60 ${
              active
                ? 'bg-amber-50/60 border border-notion-accent/40 ring-2 ring-notion-accent/30 shadow-sm'
                : 'bg-white border border-notion-border'
            }`}
          >
            <header className="flex items-baseline gap-2 mb-2">
              <span
                className={`text-xs font-mono ${
                  active ? 'text-notion-accent font-semibold' : 'text-notion-sub'
                }`}
              >
                #{d.n}
              </span>
              <h3 className="text-base font-semibold flex-1">{d.title}</h3>
              {active && (
                <span
                  className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-notion-accent shrink-0"
                  aria-label="now playing"
                >
                  <span className="relative inline-flex w-2 h-2">
                    <span className="absolute inset-0 rounded-full bg-notion-accent animate-ping opacity-60" />
                    <span className="relative w-2 h-2 rounded-full bg-notion-accent" />
                  </span>
                  <span>LIVE</span>
                </span>
              )}
            </header>
            {d.oneLine && (
              <p className="text-sm text-notion-fg/85 leading-relaxed mb-2">
                {d.oneLine}
              </p>
            )}
            <ul className="space-y-1 text-sm leading-relaxed">
              {d.bullets.map((b, j) => (
                <li key={j} className="flex">
                  <span className="text-notion-sub mr-2">·</span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </article>
        );
      })}
    </div>
  );
}
