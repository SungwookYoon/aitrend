import { usePlayerStore } from '../store/playerStore';

/** Convert an item index back to a playback timestamp (seconds). */
export function useSeekToIndex(count: number, videoId?: string | null) {
  const duration = usePlayerStore((s) => s.duration);
  const playingId = usePlayerStore((s) => s.videoId);
  const seekTo = usePlayerStore((s) => s.seekTo);
  return (idx: number) => {
    if (videoId && playingId !== videoId) return; // wrong video — let GlobalPlayer load it first
    if (!duration || count <= 0) return;
    // Jump to the start of the index slice + small offset so user lands inside content
    const t = (idx / count) * duration + 0.5;
    seekTo(t);
  };
}


/**
 * Maps current playback progress to an item index 0..count-1.
 * Returns -1 when there is no active match (e.g. the floating player is
 * showing a different video than the page we're rendering).
 *
 * The mapping is linear: progress = currentTime / duration, idx = floor(progress * count).
 * Sections are assumed to be roughly evenly distributed across the video timeline.
 *
 * @param count   number of items in the section (outline groups, steps, etc.)
 * @param videoId the video id this section belongs to. When provided, returns -1
 *                if the global player is currently playing a different video.
 */
export function useActiveIndex(count: number, videoId?: string | null): number {
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const playingId = usePlayerStore((s) => s.videoId);

  if (videoId && playingId && playingId !== videoId) return -1;
  if (!count || count <= 0) return -1;
  if (!duration || duration <= 0) return -1;

  const p = Math.max(0, Math.min(0.9999, currentTime / duration));
  return Math.min(count - 1, Math.floor(p * count));
}
