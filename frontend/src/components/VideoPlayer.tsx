import { memo, useEffect, useRef } from 'react';
import { usePlayerStore } from '../store/playerStore';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoaded = false;
const apiCallbacks: Array<() => void> = [];

function ensureYouTubeAPI() {
  if (apiLoaded) return Promise.resolve();
  return new Promise<void>((resolve) => {
    if (window.YT?.Player) {
      apiLoaded = true;
      resolve();
      return;
    }
    apiCallbacks.push(() => resolve());
    if (document.querySelector('script[data-aitrend-yt]')) return;
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.dataset.aitrendYt = '1';
    document.head.appendChild(tag);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      apiLoaded = true;
      prev?.();
      apiCallbacks.splice(0).forEach((fn) => fn());
    };
  });
}

type Props = {
  videoId: string;
  title: string;
  /** Called periodically (~1Hz) with playback time and duration in seconds. */
  onTimeUpdate?: (currentTime: number, duration: number) => void;
};

/**
 * Isolated YouTube embed. Memoized on videoId so the iframe never remounts
 * across parent re-renders (e.g., when lazy learning content arrives).
 *
 * If onTimeUpdate is provided, the YT IFrame API is loaded and polled at 1Hz.
 */
function PlayerInner({ videoId, title, onTimeUpdate }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerRef = useRef<any>(null);
  const onTimeRef = useRef(onTimeUpdate);

  // Keep latest callback without re-running setup
  useEffect(() => {
    onTimeRef.current = onTimeUpdate;
  });

  useEffect(() => {
    if (!onTimeUpdate) return;
    let cancelled = false;
    let pollHandle: number | undefined;

    (async () => {
      await ensureYouTubeAPI();
      if (cancelled || !iframeRef.current || !window.YT?.Player) return;
      try {
        playerRef.current = new window.YT.Player(iframeRef.current, {
          events: {
            onReady: () => {
              // Register seek capability so any UI element can jump the playhead.
              usePlayerStore.getState().setSeeker((s: number) => {
                try {
                  playerRef.current?.seekTo?.(s, true);
                  playerRef.current?.playVideo?.();
                } catch {
                  /* silenced */
                }
              });
              pollHandle = window.setInterval(() => {
                if (cancelled) return;
                try {
                  const t = playerRef.current?.getCurrentTime?.() ?? 0;
                  const d = playerRef.current?.getDuration?.() ?? 0;
                  onTimeRef.current?.(t, d);
                } catch {
                  /* silenced */
                }
              }, 1000);
            },
          },
        });
      } catch {
        /* silenced */
      }
    })();

    return () => {
      cancelled = true;
      if (pollHandle) window.clearInterval(pollHandle);
      try {
        usePlayerStore.getState().setSeeker(null);
        playerRef.current?.destroy?.();
      } catch {
        /* ignore */
      }
      playerRef.current = null;
    };
  }, [videoId]);

  const src =
    `https://www.youtube.com/embed/${videoId}?enablejsapi=1` +
    `&origin=${encodeURIComponent(window.location.origin)}`;

  return (
    <div className="aspect-video bg-black rounded-md overflow-hidden">
      <iframe
        ref={iframeRef}
        src={src}
        title={title}
        className="w-full h-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
      />
    </div>
  );
}

export const VideoPlayer = memo(
  PlayerInner,
  (prev, next) => prev.videoId === next.videoId
);
