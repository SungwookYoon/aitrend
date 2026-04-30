import { useEffect, useRef, useState } from 'react';
import { usePlayerStore } from '../store/playerStore';
import { VideoPlayer } from './VideoPlayer';
import { CloseIcon, ResizeIcon } from './icons';

const ANCHOR_ID = 'global-player-anchor';
const PIP_DESKTOP_DEFAULT_W = 360;
const PIP_MOBILE_DEFAULT_W = 240;
const PIP_MIN_W = 200;
const PIP_MARGIN = 12;
const PIP_WIDTH_KEY = 'aitrend.pip.width';

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function loadStoredWidth(): number | null {
  if (typeof window === 'undefined') return null;
  const v = Number(localStorage.getItem(PIP_WIDTH_KEY));
  return Number.isFinite(v) && v >= PIP_MIN_W ? v : null;
}

type Pos = { mode: 'docked' | 'pip'; top: number; left: number; width: number; height: number };

export function GlobalPlayer() {
  const { videoId, title, clear, setProgress } = usePlayerStore();
  const [pos, setPos] = useState<Pos | null>(null);
  const [pipWidth, setPipWidth] = useState<number>(() => {
    const stored = loadStoredWidth();
    if (stored) return stored;
    return typeof window !== 'undefined' && window.innerWidth < 640
      ? PIP_MOBILE_DEFAULT_W
      : PIP_DESKTOP_DEFAULT_W;
  });
  const pipWidthRef = useRef(pipWidth);
  pipWidthRef.current = pipWidth;

  // Persist resized width across sessions
  useEffect(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PIP_WIDTH_KEY, String(pipWidth));
    }
  }, [pipWidth]);

  useEffect(() => {
    if (!videoId) return;

    const update = () => {
      const anchor = document.getElementById(ANCHOR_ID);
      if (anchor) {
        const r = anchor.getBoundingClientRect();
        const visible =
          r.width > 0 &&
          r.height > 0 &&
          r.bottom > 60 && // not scrolled past the top header
          r.top < window.innerHeight - 60;
        if (visible) {
          setPos({ mode: 'docked', top: r.top, left: r.left, width: r.width, height: r.height });
          return;
        }
      }
      // Honor user-resized width (clamped to viewport).
      // 16:9 aspect ratio is locked.
      const minW = window.innerWidth < 640 ? PIP_MIN_W : 240;
      const maxW = Math.max(minW, window.innerWidth - PIP_MARGIN * 2);
      const w = clamp(pipWidthRef.current, minW, maxW);
      const h = Math.round((w * 9) / 16);
      setPos({
        mode: 'pip',
        top: window.innerHeight - h - PIP_MARGIN,
        left: window.innerWidth - w - PIP_MARGIN,
        width: w,
        height: h,
      });
    };

    update();
    const onScroll = () => update();
    const onResize = () => update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    // Catch route changes / DOM mutations
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true });
    // Catch sidebar collapse animation, etc.
    const tick = window.setInterval(update, 250);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      observer.disconnect();
      window.clearInterval(tick);
    };
  }, [videoId]);

  // Drag the top-left corner of the PiP to resize. Width is the source of
  // truth; height is derived from the 16:9 ratio.
  function startResize(e: React.PointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = pipWidthRef.current;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);

    function onMove(ev: PointerEvent) {
      // Top-left handle: dragging left (smaller clientX) grows the player.
      const dx = startX - ev.clientX;
      const minW = window.innerWidth < 640 ? PIP_MIN_W : 240;
      const maxW = Math.max(minW, window.innerWidth - PIP_MARGIN * 2);
      const newW = clamp(startW + dx, minW, maxW);
      setPipWidth(newW);
      const h = Math.round((newW * 9) / 16);
      setPos({
        mode: 'pip',
        top: window.innerHeight - h - PIP_MARGIN,
        left: window.innerWidth - newW - PIP_MARGIN,
        width: newW,
        height: h,
      });
    }
    function onUp() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  if (!videoId || !pos) return null;

  const isPip = pos.mode === 'pip';

  return (
    <div
      style={{
        position: 'fixed',
        top: pos.top,
        left: pos.left,
        width: pos.width,
        height: pos.height,
        zIndex: isPip ? 50 : 10,
      }}
      className={`transition-[top,left,width,height] duration-200 ease-out ${
        isPip
          ? 'rounded-xl overflow-hidden bg-black ring-1 ring-black/30 shadow-2xl'
          : 'rounded-md overflow-hidden bg-black'
      }`}
    >
      <VideoPlayer videoId={videoId} title={title} onTimeUpdate={setProgress} />
      {isPip && (
        <>
          {/* Resize: drag top-left corner outward to grow */}
          <button
            onPointerDown={startResize}
            aria-label="resize"
            className="absolute top-1.5 left-1.5 w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"
            style={{ cursor: 'nwse-resize', touchAction: 'none' }}
          >
            <ResizeIcon size={14} />
          </button>
          <button
            onClick={clear}
            aria-label="close"
            className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"
          >
            <CloseIcon size={14} />
          </button>
        </>
      )}
    </div>
  );
}

export const GLOBAL_PLAYER_ANCHOR_ID = ANCHOR_ID;
