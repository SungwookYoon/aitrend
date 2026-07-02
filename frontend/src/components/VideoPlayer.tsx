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
 * Isolated YouTube embed. Memoized on videoId so it never rebuilds across
 * parent re-renders (e.g., when lazy learning content arrives).
 *
 * The YT IFrame API *builds* the iframe itself from an empty host node, given
 * the videoId. We deliberately do NOT pre-render an `<iframe src=...>` and then
 * wrap it: on SPA navigation the API script is already loaded, so the wrap
 * would fire the same tick the iframe is inserted, colliding with the iframe's
 * own load and leaving the player stuck until a full reload. Letting the API
 * own the iframe from the start removes that race.
 */
function PlayerInner({ videoId, title, onTimeUpdate }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const onTimeRef = useRef(onTimeUpdate);

  // Keep latest callback without re-running setup
  useEffect(() => {
    onTimeRef.current = onTimeUpdate;
  });

  useEffect(() => {
    let cancelled = false;
    let pollHandle: number | undefined;

    (async () => {
      await ensureYouTubeAPI();
      if (cancelled || !hostRef.current || !window.YT?.Player) return;

      // The API replaces the target node with its own iframe, which conflicts
      // with React's ownership of hostRef. So give it a disposable child we
      // create and remove ourselves.
      const mount = document.createElement('div');
      mount.style.width = '100%';
      mount.style.height = '100%';
      hostRef.current.appendChild(mount);

      try {
        playerRef.current = new window.YT.Player(mount, {
          videoId,
          host: 'https://www.youtube.com',
          playerVars: {
            enablejsapi: 1,
            origin: window.location.origin,
            playsinline: 1,
            rel: 0,
          },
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
              if (!onTimeRef.current) return;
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
      // Drop the API-created iframe so the next videoId starts clean.
      if (hostRef.current) hostRef.current.innerHTML = '';
    };
  }, [videoId]);

  return (
    <div
      className="aspect-video bg-black rounded-md overflow-hidden"
      ref={hostRef}
      title={title}
    />
  );
}

export const VideoPlayer = memo(
  PlayerInner,
  (prev, next) => prev.videoId === next.videoId
);
