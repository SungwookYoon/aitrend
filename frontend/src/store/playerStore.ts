import { create } from 'zustand';

type SeekFn = (seconds: number) => void;

type PlayerState = {
  videoId: string | null;
  title: string;
  currentTime: number;
  duration: number;
  /** Set by the active VideoPlayer when YT.Player.onReady fires. */
  _seeker: SeekFn | null;
  setVideo: (videoId: string, title: string) => void;
  clear: () => void;
  setProgress: (currentTime: number, duration: number) => void;
  setSeeker: (fn: SeekFn | null) => void;
  /** Jump the global player to `seconds` and start playback. No-op if no player ready. */
  seekTo: (seconds: number) => void;
};

export const usePlayerStore = create<PlayerState>((set, get) => ({
  videoId: null,
  title: '',
  currentTime: 0,
  duration: 0,
  _seeker: null,
  setVideo: (videoId, title) => set({ videoId, title, currentTime: 0, duration: 0 }),
  clear: () => set({ videoId: null, title: '', currentTime: 0, duration: 0, _seeker: null }),
  setProgress: (currentTime, duration) => set({ currentTime, duration }),
  setSeeker: (fn) => set({ _seeker: fn }),
  seekTo: (seconds) => {
    const fn = get()._seeker;
    if (fn) fn(Math.max(0, seconds));
  },
}));
