import type { OutlineGroup } from '../../api/client';
import {
  TargetIcon,
  ToolIcon,
  ChartIcon,
  RocketIcon,
  LightbulbIcon,
  FireIcon,
  BookStackIcon,
  CompassIcon,
  SparklesIcon,
  ChannelIcon,
  TagIcon,
} from '../icons';
import type { ReactNode } from 'react';
import { useActiveIndex, useSeekToIndex } from '../../hooks/useActiveIndex';

const PALETTE: Array<ReactNode> = [
  <TargetIcon size={18} />,
  <ToolIcon size={18} />,
  <ChartIcon size={18} />,
  <RocketIcon size={18} />,
  <LightbulbIcon size={18} />,
  <FireIcon size={18} />,
  <BookStackIcon size={18} />,
  <CompassIcon size={18} />,
  <SparklesIcon size={18} />,
  <ChannelIcon size={18} />,
];

function emojiToIcon(emoji: string): ReactNode | null {
  switch (emoji) {
    case '🎯':
      return <TargetIcon size={18} />;
    case '🛠️':
    case '🛠':
    case '⚙️':
      return <ToolIcon size={18} />;
    case '📊':
    case '📈':
      return <ChartIcon size={18} />;
    case '🚀':
      return <RocketIcon size={18} />;
    case '💡':
      return <LightbulbIcon size={18} />;
    case '🔥':
      return <FireIcon size={18} />;
    case '📚':
    case '📖':
      return <BookStackIcon size={18} />;
    case '🌐':
    case '🧭':
      return <CompassIcon size={18} />;
    case '✨':
    case '🤖':
      return <SparklesIcon size={18} />;
    default:
      return null;
  }
}

export function OutlineSection({
  outline,
  videoId,
}: {
  outline: OutlineGroup[];
  videoId?: string;
}) {
  const activeIdx = useActiveIndex(outline.length, videoId);
  const seek = useSeekToIndex(outline.length, videoId);
  if (!outline.length) return null;
  return (
    <div className="divide-y divide-notion-border">
      {outline.map((g, i) => {
        const icon = emojiToIcon(g.emoji) ?? PALETTE[i % PALETTE.length] ?? <TagIcon size={18} />;
        const active = i === activeIdx;
        return (
          <article
            key={i}
            onClick={() => seek(i)}
            title="클릭하여 영상 해당 부분으로 이동"
            className={`grid grid-cols-[2.5rem_1fr] sm:grid-cols-[3rem_1fr] gap-x-3 sm:gap-x-5 py-6 first:pt-0 last:pb-2 transition-colors duration-300 -mx-3 px-3 rounded cursor-pointer hover:bg-notion-hover/60 ${
              active ? 'bg-amber-50/60 hover:bg-amber-50/80' : ''
            }`}
          >
            {/* 좌측: 챕터 번호 */}
            <div className="pt-1 text-right">
              <div
                className={`text-[11px] font-mono tracking-widest transition-colors ${
                  active ? 'text-notion-accent font-semibold' : 'text-notion-sub'
                }`}
              >
                {String(i + 1).padStart(2, '0')}
              </div>
              <div
                className={`mt-2 hidden sm:block w-px h-12 ml-auto transition-colors ${
                  active ? 'bg-notion-accent' : 'bg-notion-border'
                }`}
              />
            </div>

            {/* 우측: 본문 */}
            <div>
              <header className="flex items-center gap-2 mb-4 pb-2 border-b border-notion-border/70">
                <span className="text-notion-accent inline-flex items-center justify-center w-5 h-5 shrink-0">
                  {icon}
                </span>
                <h3 className="text-[17px] font-bold tracking-tight">{g.label}</h3>
                {active && <NowPlayingPulse />}
              </header>

              <div className="space-y-3 text-[15px] leading-7 text-notion-fg/90">
                {g.bullets.map((b, j) => (
                  <p
                    key={j}
                    className="grid grid-cols-[1.25rem_1fr] gap-x-2 items-baseline"
                  >
                    <span className="font-mono text-[11px] text-notion-sub pt-1 text-right">
                      {j + 1}.
                    </span>
                    <span>{b}</span>
                  </p>
                ))}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function NowPlayingPulse() {
  return (
    <span
      className="inline-flex items-center gap-1 ml-auto text-[10px] uppercase tracking-wider text-notion-accent shrink-0"
      aria-label="now playing"
    >
      <span className="relative inline-flex w-2 h-2">
        <span className="absolute inset-0 rounded-full bg-notion-accent animate-ping opacity-60" />
        <span className="relative w-2 h-2 rounded-full bg-notion-accent" />
      </span>
      <span>LIVE</span>
    </span>
  );
}
