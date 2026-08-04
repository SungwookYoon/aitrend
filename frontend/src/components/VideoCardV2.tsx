import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Video } from '../api/client';
import { V2_ACCENT } from './V2Chrome';

/**
 * aiword-styled video card for the v2 experience: white surface, rounded-2xl,
 * thin slate border with a soft layered shadow, indigo hover accent. Links stay
 * inside v2 (/v2/video/:id). Separate from VideoCard so v1 is untouched.
 */
export function VideoCardV2({ video }: { video: Video }) {
  const date = video.published_at?.slice(0, 10) ?? '';
  const dur = formatDuration(video.duration_sec ?? 0);
  const [broken, setBroken] = useState(false);
  const [hover, setHover] = useState(false);

  return (
    <Link
      to={`/v2/video/${video.id}`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className="group rounded-2xl overflow-hidden bg-white border border-[#E6E8EC] flex flex-col transition-all duration-200"
      style={{
        boxShadow: hover
          ? '0 6px 20px rgba(2,6,23,0.10), 0 2px 6px rgba(2,6,23,0.06)'
          : '0 1px 2px rgba(2,6,23,0.04), 0 4px 12px rgba(2,6,23,0.05)',
        transform: hover ? 'translateY(-3px)' : 'none',
        borderColor: hover ? V2_ACCENT : '#E6E8EC',
      }}
    >
      <div className="relative aspect-video bg-slate-100 overflow-hidden">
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
          <span className="absolute bottom-2 right-2 text-[11px] font-mono bg-black/75 text-white px-1.5 py-0.5 rounded-md">
            {dur}
          </span>
        )}
      </div>
      <div className="p-4 flex-1 flex flex-col">
        <h3
          className="text-[15px] font-bold leading-snug line-clamp-2 mb-2 transition-colors"
          style={{ color: hover ? V2_ACCENT : '#0f172a' }}
        >
          {video.title}
        </h3>
        <div className="text-[13px] text-slate-500 flex items-center gap-1.5 mt-auto">
          <span className="truncate flex-1">{video.channel_title ?? ''}</span>
          {date && (
            <>
              <span className="text-[#E6E8EC]">·</span>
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
      <span className="text-2xl font-semibold text-slate-500 select-none">{initials || '▶'}</span>
    </div>
  );
}
