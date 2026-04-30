import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Video } from '../api/client';

export function VideoCard({ video }: { video: Video }) {
  const date = video.published_at?.slice(0, 10) ?? '';
  const dur = formatDuration(video.duration_sec ?? 0);
  const [broken, setBroken] = useState(false);
  return (
    <Link
      to={`/video/${video.id}`}
      className="group rounded-xl overflow-hidden bg-white border border-notion-border hover:border-notion-fg/20 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 flex flex-col"
    >
      <div className="relative aspect-video bg-notion-softbg overflow-hidden">
        {video.thumbnail && !broken ? (
          <img
            src={video.thumbnail}
            alt={video.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setBroken(true)}
          />
        ) : (
          <ThumbPlaceholder title={video.title} />
        )}
        {dur && (
          <span className="absolute bottom-2 right-2 text-[11px] font-mono bg-black/75 text-white px-1.5 py-0.5 rounded">
            {dur}
          </span>
        )}
      </div>
      <div className="p-3.5 flex-1 flex flex-col">
        <h3 className="text-[14px] font-semibold leading-snug line-clamp-2 mb-2 group-hover:text-notion-accent transition-colors">
          {video.title}
        </h3>
        <div className="text-xs text-notion-sub flex items-center gap-1.5 mt-auto">
          <span className="truncate flex-1">{video.channel_title ?? ''}</span>
          {date && (
            <>
              <span className="text-notion-border">·</span>
              <span className="shrink-0 font-mono">{date.slice(5)}</span>
            </>
          )}
        </div>
      </div>
    </Link>
  );
}

function formatDuration(sec: number) {
  if (!sec) return '';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function ThumbPlaceholder({ title }: { title: string }) {
  // 제목 해시로 파스텔 그라데이션 — 시드 영상도 보기 좋게
  const hash = [...title].reduce((a, c) => a + c.charCodeAt(0), 0);
  const hue = hash % 360;
  const initials = title
    .replace(/[^A-Za-z0-9가-힣\s]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('');
  return (
    <div
      className="w-full h-full flex items-center justify-center"
      style={{
        background: `linear-gradient(135deg, hsl(${hue} 70% 92%), hsl(${(hue + 40) % 360} 70% 88%))`,
      }}
    >
      <span className="text-2xl font-semibold text-notion-fg/70 select-none">
        {initials || '▶'}
      </span>
    </div>
  );
}
