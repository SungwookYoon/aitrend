import type { StepItem } from '../../api/client';
import { useActiveIndex, useSeekToIndex } from '../../hooks/useActiveIndex';

export function StepsSection({
  steps,
  videoId,
}: {
  steps: StepItem[];
  videoId?: string;
}) {
  const activeIdx = useActiveIndex(steps.length, videoId);
  const seek = useSeekToIndex(steps.length, videoId);
  if (!steps.length) return null;
  return (
    <ol className="space-y-2">
      {steps.map((s, i) => {
        const active = i === activeIdx;
        return (
          <li
            key={s.n}
            onClick={() => seek(i)}
            title="클릭하여 영상 해당 부분으로 이동"
            className={`flex items-start gap-3 px-3 py-2 rounded-md border transition-colors duration-300 cursor-pointer hover:bg-notion-hover/60 ${
              active
                ? 'bg-amber-50/70 border-notion-accent/40 ring-1 ring-notion-accent/30'
                : 'bg-white border-notion-border'
            }`}
          >
            <span
              className={`shrink-0 w-6 h-6 rounded-full text-xs font-semibold flex items-center justify-center transition-transform ${
                active
                  ? 'bg-notion-accent text-white scale-110'
                  : 'bg-notion-accent text-white'
              }`}
            >
              {s.n}
            </span>
            <span className="text-sm leading-6 flex-1">{s.title}</span>
            {active && (
              <span className="text-[10px] uppercase tracking-wider text-notion-accent font-semibold shrink-0 self-center">
                ▶
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
