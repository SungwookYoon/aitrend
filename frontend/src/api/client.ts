const BASE = '/api';

/**
 * Translation language ONLY follows the user's UI choice if they explicitly
 * toggled it via the language menu. Browser-default EN/JA users see the
 * canonical Korean content (so we don't burn translation tokens on visitors
 * that may not even read the article). They can opt in by clicking the toggle.
 *
 * The toggle flag is set in `LanguageToggle.tsx` whenever the user picks a
 * language manually. UI labels still respect the browser language separately
 * (handled by react-i18next).
 */
const EXPLICIT_FLAG = 'aitrend.lang.explicit';

function currentLang(): 'ko' | 'en' | 'ja' {
  if (typeof localStorage === 'undefined') return 'ko';
  if (localStorage.getItem(EXPLICIT_FLAG) !== '1') return 'ko';
  const v = localStorage.getItem('i18nextLng') || '';
  if (v.startsWith('en')) return 'en';
  if (v.startsWith('ja')) return 'ja';
  return 'ko';
}

function withLang(path: string): string {
  const lang = currentLang();
  if (lang === 'ko') return path;
  return path + (path.includes('?') ? '&' : '?') + 'lang=' + lang;
}

export const i18nFlags = {
  markExplicit() {
    if (typeof localStorage !== 'undefined') localStorage.setItem(EXPLICIT_FLAG, '1');
  },
  isExplicit() {
    return typeof localStorage !== 'undefined' && localStorage.getItem(EXPLICIT_FLAG) === '1';
  },
};

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  // Lazy import to avoid circular deps at module init
  const { getAuthHeader, useAuthStore } = await import('../store/authStore');
  const headers = {
    'Content-Type': 'application/json',
    ...getAuthHeader(),
    ...(init?.headers as Record<string, string> | undefined),
  };
  const res = await fetch(BASE + path, {
    ...init,
    headers,
  });
  if (res.status === 401) {
    // Session expired or never authenticated; drop any stale token client-side.
    useAuthStore.getState().clear();
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status} ${text}`);
  }
  return (await res.json()) as T;
}

export type Channel = {
  id: string;
  handle: string;
  title: string;
  thumbnail: string | null;
  description?: string | null;
  subscriber_count?: number | null;
  channel_url?: string | null;
  meta_updated_at?: string | null;
  added_at?: string;
  /** Exponential-decay weighted sum of recent uploads (last 7 days). */
  hot_score?: number;
  /** Number of uploads in the last 7 days. */
  recent_count?: number;
  /** ISO timestamp of the latest upload in the last 7 days. */
  last_upload_at?: string | null;
  /** First user to register this channel — null = system seed. */
  discovered_by?: string | null;
  discovered_at?: string | null;
  discoverer_name?: string | null;
  discoverer_picture?: string | null;
};

export type ChannelDetail = {
  channel: Channel;
  stats: { videos: number; latest_at: string | null; total_seconds: number | null };
};

export type Video = {
  id: string;
  channel_id: string;
  channel_title?: string;
  channel_handle?: string;
  title: string;
  thumbnail: string | null;
  published_at: string | null;
  duration_sec: number | null;
  description: string | null;
  /** First user to surface this video — inherited from the channel's discoverer. */
  discovered_by?: string | null;
  discovered_at?: string | null;
  discoverer_name?: string | null;
  discoverer_picture?: string | null;
};

export type Summary = {
  videoId: string;
  oneLine: string;
  bullets: string[];
  keywords: string[];
  curatorNote?: string | null;
  curatorNoteAt?: string | null;
  model: string;
  cached: boolean;
};

export type OutlineGroup = { emoji: string; label: string; bullets: string[] };
export type StepItem = { n: number; title: string };
export type DetailSection = { n: number; title: string; oneLine: string; bullets: string[] };
export type QuizQuestion = {
  q: string;
  choices: [string, string, string, string];
  answerIdx: 0 | 1 | 2 | 3;
  explanation: string;
};
export type LearningContent = {
  description: string;
  hashtags: string[];
  outline: OutlineGroup[];
  steps: StepItem[];
  details: DetailSection[];
  quiz: QuizQuestion[];
};
export type QuizAttempt = { q_idx: number; selected_idx: number; is_correct: number };

export type LearningItem = {
  id: string;
  video_id: string;
  bullet_idx: number | null;
  text: string;
  status: 'todo' | 'studying' | 'done';
  difficulty: 'easy' | 'medium' | 'hard' | null;
  est_minutes: number | null;
};

export type TrendsData = {
  week: string;
  topics: Array<{ id: string; label: string; description: string; videoIds: string[]; momentum: number }>;
  topKeywords: Array<{ keyword: string; count: number }>;
  channelShare: Array<{ id: string; title: string; videos: number }>;
};

export type Health = {
  ok: boolean;
  mock: { youtube: boolean; claude: boolean; kie: boolean };
  model: { llm: string; image: string };
};

export const api = {
  health: () => req<Health>('/health'),
  channels: {
    list: () => req<{ channels: Channel[] }>('/channels'),
    get: (id: string) => req<ChannelDetail>(`/channels/${id}`),
    refreshMeta: (id: string) =>
      req<{ ok: true }>(`/channels/${id}/refresh-meta`, { method: 'POST', body: '{}' }),
    add: (handle: string) =>
      req<Channel>('/channels', { method: 'POST', body: JSON.stringify({ handle }) }),
    remove: (id: string) => req<{ ok: true }>(`/channels/${id}`, { method: 'DELETE' }),
    videos: (id: string, limit = 50) =>
      req<{ videos: Video[] }>(`/channels/${id}/videos?limit=${limit}`),
    discover: (keywords: string[] = []) =>
      req<{ candidates: Array<{ channelId: string; handle: string; title: string; final: number; reason: string }> }>(
        '/channels/discover',
        { method: 'POST', body: JSON.stringify({ keywords }) }
      ),
  },
  videos: {
    list: (params: { q?: string; channelId?: string; limit?: number } = {}) => {
      const qs = new URLSearchParams();
      if (params.q) qs.set('q', params.q);
      if (params.channelId) qs.set('channelId', params.channelId);
      if (params.limit) qs.set('limit', String(params.limit));
      return req<{ videos: Video[] }>(`/videos?${qs.toString()}`);
    },
    get: (id: string) => req<{ video: Video }>(`/videos/${id}`),
    summary: (id: string) => req<Summary>(withLang(`/videos/${id}/summary`)),
    refreshSummary: (id: string) =>
      req<Summary>(withLang(`/videos/${id}/refresh-summary`), { method: 'POST' }),
    setCuratorNote: (id: string, note: string) =>
      req<{ ok: true; note: string | null }>(`/videos/${id}/curator-note`, {
        method: 'PUT',
        body: JSON.stringify({ note }),
      }),
    /** Pro tier — downloads the per-video PDF using the active session token. */
    downloadPdf: async (id: string, fallbackTitle: string) => {
      const { getAuthHeader, useAuthStore } = await import('../store/authStore');
      const headers: Record<string, string> = { ...getAuthHeader() };
      const res = await fetch(withLang(`/videos/${id}/pdf`), { headers });
      if (res.status === 401) {
        useAuthStore.getState().clear();
        throw new Error('sign-in required');
      }
      if (res.status === 402) {
        throw new Error('pro plan required');
      }
      if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
      const disp = res.headers.get('Content-Disposition') ?? '';
      const m = disp.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/);
      const filename = m ? decodeURIComponent(m[1]) : `${fallbackTitle}.pdf`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    },
  },
  learningContent: {
    get: (videoId: string, refresh = false) =>
      req<LearningContent>(
        withLang(`/videos/${videoId}/learning-content${refresh ? '?refresh=1' : ''}`)
      ),
    quizAnswer: (videoId: string, qIdx: number, selectedIdx: number) =>
      req<{ correct: boolean; answerIdx: number; explanation: string }>(
        `/videos/${videoId}/quiz/answer`,
        { method: 'POST', body: JSON.stringify({ qIdx, selectedIdx }) }
      ),
    quizAttempts: (videoId: string) =>
      req<{ attempts: QuizAttempt[] }>(`/videos/${videoId}/quiz/attempts`),
  },
  learning: {
    list: (videoId: string) => req<{ items: LearningItem[] }>(withLang(`/videos/${videoId}/learning`)),
    generate: (videoId: string) =>
      req<{ items: LearningItem[] }>(withLang(`/videos/${videoId}/learning`), { method: 'POST' }),
    updateStatus: (itemId: string, status: 'todo' | 'studying' | 'done') =>
      req<{ ok: true }>(`/learning/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    progress: () =>
      req<{ todo: number; studying: number; done: number; total: number }>('/learning/progress'),
  },
  trends: {
    get: (week?: string) => req<TrendsData>(`/trends${week ? `?week=${week}` : ''}`),
    refresh: () => req<TrendsData>('/trends/refresh', { method: 'POST', body: '{}' }),
  },
  pins: {
    list: () => req<{ pins: Video[] }>('/pins'),
    add: (videoId: string) =>
      req<{ ok: true }>('/pins', { method: 'POST', body: JSON.stringify({ videoId }) }),
    remove: (videoId: string) => req<{ ok: true }>(`/pins/${videoId}`, { method: 'DELETE' }),
  },
  stats: {
    sustainability: () =>
      req<{
        series: Array<{ day: string; claude_cost: number; kie_cost: number; calls: number; views: number }>;
        ops: Array<{ operation: string; calls: number; cost: number }>;
        totals: { cost30: number; calls30: number; views30: number; costPer1000Views: number };
      }>('/stats/sustainability'),
    pv: (path: string) =>
      req<{ ok: true }>('/stats/pv', { method: 'POST', body: JSON.stringify({ path }) }).catch(() => null),
  },
  digests: {
    list: () =>
      req<{
        digests: Array<{
          id: string;
          weekStart: string;
          weekEnd: string;
          title: string;
          intro: string;
          topics: Array<{ keyword: string; count: number }>;
          channelBreakdown: Array<{ channelId: string; title: string; videos: number }>;
          generatedAt: string;
        }>;
      }>('/digests'),
    get: (id: string) =>
      req<{
        id: string;
        weekStart: string;
        weekEnd: string;
        title: string;
        intro: string;
        topics: Array<{ keyword: string; count: number }>;
        channelBreakdown: Array<{ channelId: string; title: string; videos: number }>;
        generatedAt: string;
        videos: Array<{
          id: string;
          title: string;
          thumbnail: string | null;
          publishedAt: string;
          durationSec: number;
          channelId: string;
          channelTitle: string;
          channelHandle: string;
          oneLine: string;
          keywords: string[];
        }>;
      }>(`/digests/${id}`),
    build: (force = false) =>
      req<{ id: string; weekStart: string; weekEnd: string }>('/digests/build', {
        method: 'POST',
        body: JSON.stringify({ force }),
      }),
  },
  crawl: {
    all: (sinceDays = 7, limit = 30) =>
      req<{ started: boolean; sinceDays: number; limit: number; total: number; statusUrl: string }>(
        '/crawl',
        { method: 'POST', body: JSON.stringify({ sinceDays, limit }) }
      ),
    status: () =>
      req<{
        running: boolean;
        sinceDays: number;
        limit: number;
        startedAt: string | null;
        finishedAt: string | null;
        completed: number;
        total: number;
        current: string | null;
        results: Array<{ channelId: string; handle: string; inserted: number; total: number; error?: string }>;
        error: string | null;
      }>('/crawl/status'),
    channel: (channelId: string, sinceDays = 7) =>
      req<{ channelId: string; inserted: number; total: number }>(
        `/crawl/channel/${channelId}`,
        { method: 'POST', body: JSON.stringify({ sinceDays }) }
      ),
  },
  webtoon: {
    list: (videoId: string) =>
      req<{ panels: Array<{ panelIdx: number; url: string; scenePrompt: string }> }>(
        `/webtoon/videos/${videoId}/webtoon`
      ),
    generate: (videoId: string, panels: 1 | 2 | 4, style: 'webtoon' | 'manga' | 'sketch') =>
      req<{ panels: Array<{ panelIdx: number; url: string }> }>(
        `/webtoon/videos/${videoId}/webtoon`,
        { method: 'POST', body: JSON.stringify({ panels, style }) }
      ),
  },
  generationQueue: {
    status: () =>
      req<{
        running: boolean;
        pending: number;
        current: { videoId: string; source: string; elapsedMs: number } | null;
        upcoming: Array<{ videoId: string; source: string }>;
        recent: Array<{
          videoId: string;
          source: string;
          summaryGenerated: boolean;
          learningGenerated: boolean;
          skipped: boolean;
          error?: string;
          finishedAt: string;
        }>;
      }>('/generation-queue/status'),
    enqueue: (videoId: string) =>
      req<{ queued: boolean; videoId: string }>('/generation-queue/enqueue', {
        method: 'POST',
        body: JSON.stringify({ videoId }),
      }),
  },
  discoverers: {
    list: () =>
      req<{
        leaders: Array<{
          userId: string;
          name: string | null;
          picture: string | null;
          channelCount: number;
          videoCount: number;
          digestPicks: number;
          awards: Array<'scout' | 'curator' | 'trendsetter' | 'whisperer'>;
        }>;
      }>('/discoverers'),
    get: (userId: string) =>
      req<{
        user: { id: string; name: string | null; picture: string | null };
        channels: Array<{ id: string; handle: string; title: string; thumbnail: string | null; discovered_at: string }>;
        videos: Array<{
          id: string;
          title: string;
          thumbnail: string | null;
          published_at: string | null;
          discovered_at: string;
          channel_title: string | null;
          channel_handle: string | null;
        }>;
        awards: Array<'scout' | 'curator' | 'trendsetter' | 'whisperer'>;
      }>(`/discoverers/${userId}`),
  },
  report: {
    download: async (params: {
      title: string;
      videoIds: string[];
      format: 'md' | 'pdf';
      includeWebtoon: boolean;
      panelsPerVideo: 1 | 2 | 4;
      style: 'webtoon' | 'manga' | 'sketch';
    }) => {
      const res = await fetch(`${BASE}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${params.title}.${params.format}`;
      a.click();
      URL.revokeObjectURL(url);
    },
    preview: (params: {
      title: string;
      videoIds: string[];
      includeWebtoon: boolean;
      panelsPerVideo: 1 | 2 | 4;
      style: 'webtoon' | 'manga' | 'sketch';
    }) =>
      req<{ markdown: string; assetMap: Record<string, string> }>('/report/preview', {
        method: 'POST',
        body: JSON.stringify(params),
      }),
  },
};
