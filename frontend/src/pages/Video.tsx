import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, type Video, type Summary, type LearningContent } from '../api/client';
import { LearningChecklist } from '../components/LearningChecklist';
import { OutlineSection } from '../components/learning/OutlineSection';
import { StepsSection } from '../components/learning/StepsSection';
import { DetailsSection } from '../components/learning/DetailsSection';
import { QuizSection } from '../components/learning/QuizSection';
import { Section } from '../components/learning/Section';
import { TocSidebar } from '../components/learning/TocSidebar';
import { GLOBAL_PLAYER_ANCHOR_ID } from '../components/GlobalPlayer';
import { usePlayerStore } from '../store/playerStore';
import { useAuthStore } from '../store/authStore';
import { AdminWebtoon } from '../components/AdminWebtoon';
import { StepsRemote, useStepsRemoteVisible } from '../components/StepsRemote';
import { AdSlot } from '../components/AdSlot';
import { AD_SLOTS } from '../components/adSlots';
import { PageSkeleton } from '../components/Loading';
import { DiscovererBadge } from '../components/DiscovererBadge';
import {
  ArrowLeftIcon,
  PinIcon,
  RefreshIcon,
  DownloadIcon,
  LightbulbIcon,
  ClipboardListIcon,
  StepsIcon,
  BookStackIcon,
  QuestionIcon,
  ChecklistIcon,
  CloseIcon,
} from '../components/icons';

export function VideoPage() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const nav = useNavigate();
  const [video, setVideo] = useState<Video | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [content, setContent] = useState<LearningContent | null>(null);
  const [pinned, setPinned] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [genBusy, setGenBusy] = useState(false);
  const [autoFollow, setAutoFollow] = useState<boolean>(
    () => localStorage.getItem('aitrend.autoFollow') !== '0'
  );
  const [floating, setFloating] = useState(false);
  const [remoteVisible, setRemoteVisible] = useStepsRemoteVisible();
  const lastScrolledIdRef = useRef<string>('');
  const userInterruptRef = useRef<number>(0);

  // Tell the GlobalPlayer which video to mount
  useEffect(() => {
    if (video) usePlayerStore.getState().setVideo(video.id, video.title);
  }, [video?.id, video?.title]);

  // Detect "PiP mode" — user has scrolled past where the docked player sat.
  // We collapse the player anchor and widen the learning notes column.
  useEffect(() => {
    const onScroll = () => setFloating(window.scrollY > 360);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false; // guards against stale resolves when user navigates away
    setLoading(true);
    setNotFound(false);
    setVideo(null);
    setSummary(null);
    setContent(null);

    // Fire all four fetches in parallel — they're all keyed by the same id and
    // none depends on the others' response shape on the client. On a fully
    // cached video this collapses ~3 round-trips into 1 and shaves ~150ms.
    Promise.allSettled([
      api.videos.get(id),
      api.videos.summary(id),
      api.pins.list(),
      api.learningContent.get(id),
    ])
      .then(([vRes, sRes, pRes, cRes]) => {
        if (cancelled) return;

        // Video gates the page — if it 404s the rest is moot.
        if (vRes.status === 'rejected') {
          if (vRes.reason instanceof Error && vRes.reason.message.startsWith('404')) {
            setNotFound(true);
          }
          return;
        }
        setVideo(vRes.value.video);

        if (sRes.status === 'fulfilled') setSummary(sRes.value);
        // /summary 5xx is non-fatal — likely transcript fetch hiccup, user can refresh

        if (pRes.status === 'fulfilled') {
          setPinned(pRes.value.pins.some((p) => p.id === id));
        }

        if (cRes.status === 'fulfilled') {
          setContent(cRes.value);
        }
        // /learning-content can legitimately fail if summary hasn't generated yet;
        // user sees the "generate" button and triggers it manually.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // Re-fetch when the user switches UI language so summaries/learning content
    // are returned in the requested language by the server.
  }, [id, i18n.resolvedLanguage]);

  async function generateContent(refresh = false) {
    if (!id) return;
    setGenBusy(true);
    try {
      const c = await api.learningContent.get(id, refresh);
      setContent(c);
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setGenBusy(false);
    }
  }

  // Persist toggle
  useEffect(() => {
    localStorage.setItem('aitrend.autoFollow', autoFollow ? '1' : '0');
  }, [autoFollow]);

  // Pause auto-follow briefly when the user scrolls manually
  useEffect(() => {
    if (!autoFollow) return;
    const onWheel = () => (userInterruptRef.current = Date.now());
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchmove', onWheel, { passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchmove', onWheel);
    };
  }, [autoFollow]);

  // Subscribe to player progress and scroll when target detail section changes
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);

  useEffect(() => {
    if (!autoFollow) return;
    if (Date.now() - userInterruptRef.current < 4000) return;
    if (!duration || duration < 1) return;
    const details = content?.details ?? [];
    if (!details.length) return;
    const progress = Math.max(0, Math.min(0.999, currentTime / duration));
    const idx = Math.min(details.length - 1, Math.floor(progress * details.length));
    const targetId = `detail-${details[idx].n}`;
    if (targetId === lastScrolledIdRef.current) return;
    const el = document.getElementById(targetId);
    if (!el) return;
    lastScrolledIdRef.current = targetId;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [autoFollow, content, currentTime, duration]);

  async function togglePin() {
    if (!id) return;
    if (pinned) await api.pins.remove(id);
    else await api.pins.add(id);
    setPinned(!pinned);
  }

  const tocEntries = useMemo(() => {
    const out: Array<{ id: string; icon: React.ReactNode; label: string; meta?: string }> = [];
    if (summary)
      out.push({ id: 'sec-summary', icon: <LightbulbIcon size={14} />, label: t('video.one_line') });
    if (content?.outline.length)
      out.push({ id: 'sec-outline', icon: <ClipboardListIcon size={14} />, label: t('video.outline'), meta: String(content.outline.length) });
    if (content?.steps.length)
      out.push({ id: 'sec-steps', icon: <StepsIcon size={14} />, label: t('video.steps'), meta: String(content.steps.length) });
    if (content?.details.length)
      out.push({ id: 'sec-details', icon: <BookStackIcon size={14} />, label: t('video.details'), meta: String(content.details.length) });
    if (content?.quiz.length)
      out.push({ id: 'sec-quiz', icon: <QuestionIcon size={14} />, label: t('video.quiz'), meta: String(content.quiz.length) });
    out.push({ id: 'sec-learning', icon: <ChecklistIcon size={14} />, label: t('video.learning') });
    return out;
  }, [summary, content, t]);

  if (notFound) {
    return (
      <div className="max-w-xl mx-auto px-6 py-16 text-center">
        <h1 className="text-xl font-semibold mb-2">{t('video.not_found_title')}</h1>
        <p className="text-sm text-notion-sub mb-6">{t('video.not_found_hint')}</p>
        <button className="nt-btn" onClick={() => nav('/', { replace: true })}>
          <ArrowLeftIcon size={14} />
          {t('nav.home')}
        </button>
      </div>
    );
  }
  if (loading || !video) {
    return <PageSkeleton />;
  }

  return (
    <div className="max-w-[1480px] mx-auto px-4 py-5 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <button className="nt-btn" onClick={() => nav(-1)}>
          <ArrowLeftIcon size={14} />
          {t('common.back')}
        </button>
        <div className="flex gap-2">
          <button className={pinned ? 'nt-btn-primary' : 'nt-btn'} onClick={togglePin}>
            <PinIcon size={14} />
            {t('nav.pins')}
          </button>
          <PdfDownloadButton videoId={video.id} title={video.title} />
        </div>
      </div>

      <header className="mb-5">
        <h1 className="text-2xl font-bold leading-tight mb-2">{video.title}</h1>
        <div className="text-sm text-notion-sub flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{video.channel_title}</span>
          {video.published_at && <span>· {video.published_at.slice(0, 10)}</span>}
          {video.duration_sec ? <span>· {fmtDur(video.duration_sec)}</span> : null}
          <DiscovererBadge
            userId={video.discovered_by}
            name={video.discoverer_name}
            picture={video.discoverer_picture}
            compact
          />
        </div>
        {content?.hashtags?.length ? (
          <div className="mt-3">
            {Array.from(new Set(content.hashtags)).map((h, i) => (
              <span key={`${h}-${i}`} className="nt-chip">#{h}</span>
            ))}
          </div>
        ) : null}
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 좌: 플레이어 anchor + TOC (sticky). GlobalPlayer overlays the anchor. */}
        <aside
          className={`transition-[width] ${floating ? 'lg:col-span-3' : 'lg:col-span-5'}`}
        >
          <div className="lg:sticky lg:top-4 space-y-4">
            {/* GlobalPlayer absolutely positions itself onto this anchor */}
            <div
              id={GLOBAL_PLAYER_ANCHOR_ID}
              className={`bg-black rounded-md transition-[height] duration-300 ${
                floating ? 'h-0 overflow-hidden' : 'aspect-video'
              }`}
              aria-label="player slot"
            />
            <div className="space-y-4">

            {content?.description && (
              <div className="text-xs text-notion-sub leading-relaxed">
                {content.description}
              </div>
            )}

            <div className="border-t border-notion-border pt-4">
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs uppercase tracking-wide text-notion-sub font-semibold">
                  {t('video.toc')}
                </div>
                <label className="flex items-center gap-1.5 text-xs text-notion-sub cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="accent-notion-accent"
                    checked={autoFollow}
                    onChange={(e) => setAutoFollow(e.target.checked)}
                  />
                  <span>{t('video.follow')}</span>
                </label>
              </div>
              <TocSidebar entries={tocEntries} />
            </div>

            {!content && (
              <button
                className="nt-btn-primary w-full justify-center"
                onClick={() => generateContent(false)}
                disabled={genBusy}
              >
                {genBusy ? t('section.generating') : t('section.generate')}
              </button>
            )}
            {content && (
              <button
                className="nt-btn w-full justify-center text-xs"
                onClick={() => generateContent(true)}
                disabled={genBusy}
              >
                <RefreshIcon size={12} />
                {genBusy ? t('section.generating') : t('video.regenerate_learning')}
              </button>
            )}

            {content?.steps?.length ? (
              <button
                className="nt-btn w-full justify-center text-xs"
                onClick={() => setRemoteVisible(!remoteVisible)}
              >
                {remoteVisible ? t('remote.toggle_hide') : t('remote.toggle_show')}
              </button>
            ) : null}

            <AdminWebtoon videoId={video.id} />
            </div>
          </div>
        </aside>

        {/* 우: 학습 보고서 본문 */}
        <main
          className={`min-w-0 transition-[width] ${floating ? 'lg:col-span-9' : 'lg:col-span-7'}`}
        >
          {summary && (
            <Section id="sec-summary" icon={<LightbulbIcon size={18} />} title={t('video.one_line')}>
              <p className="text-base leading-relaxed bg-blue-50/50 border-l-2 border-notion-accent pl-4 py-2 rounded">
                {summary.oneLine}
              </p>
              <ul className="mt-4 space-y-1.5 text-sm leading-relaxed">
                {summary.bullets.map((b, i) => (
                  <li key={i} className="flex">
                    <span className="text-notion-sub mr-2">·</span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              {summary.keywords?.length > 0 && (
                <div className="mt-4">
                  {Array.from(new Set(summary.keywords)).map((k, i) => (
                    <span key={`${k}-${i}`} className="nt-chip">#{k}</span>
                  ))}
                </div>
              )}
            </Section>
          )}

          {content?.outline.length ? (
            <Section
              id="sec-outline"
              icon={<ClipboardListIcon size={18} />}
              title={t('video.outline')}
              count={content.outline.length}
            >
              <OutlineSection outline={content.outline} videoId={video.id} />
            </Section>
          ) : null}

          {content?.steps.length ? (
            <Section
              id="sec-steps"
              icon={<StepsIcon size={18} />}
              title={t('video.steps')}
              count={content.steps.length}
            >
              <StepsSection steps={content.steps} videoId={video.id} />
            </Section>
          ) : null}

          {content?.details.length ? (
            <Section
              id="sec-details"
              icon={<BookStackIcon size={18} />}
              title={t('video.details')}
              count={content.details.length}
            >
              <DetailsSection details={content.details} videoId={video.id} />
            </Section>
          ) : null}

          {content?.quiz.length ? (
            <Section
              id="sec-quiz"
              icon={<QuestionIcon size={18} />}
              title={t('video.quiz')}
              count={content.quiz.length}
            >
              <QuizSection videoId={video.id} questions={content.quiz} />
            </Section>
          ) : null}

          <Section id="sec-learning" icon={<ChecklistIcon size={18} />} title={t('video.learning')}>
            <LearningChecklist videoId={video.id} />
          </Section>

          <AdSlot slot={AD_SLOTS.video} format="auto" minHeight={250} className="mt-8" />
        </main>
      </div>

      {remoteVisible && content?.steps?.length ? (
        <StepsRemote
          steps={content.steps}
          videoId={video.id}
          onClose={() => setRemoteVisible(false)}
        />
      ) : null}
    </div>
  );
}

function fmtDur(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function PdfDownloadButton({ videoId, title }: { videoId: string; title: string }) {
  const { t } = useTranslation();
  const authUser = useAuthStore((s) => s.user);
  const canDownload = !!(authUser?.isPro || authUser?.isAdmin);
  const [busy, setBusy] = useState(false);

  async function onClick() {
    if (!authUser) {
      alert(t('pro.signin_required'));
      return;
    }
    if (!canDownload) {
      alert(t('pro.upgrade_hint'));
      return;
    }
    setBusy(true);
    try {
      await api.videos.downloadPdf(videoId, title);
    } catch (e) {
      const msg = (e as Error).message;
      if (msg === 'pro plan required') alert(t('pro.upgrade_hint'));
      else if (msg === 'sign-in required') alert(t('pro.signin_required'));
      else alert(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      className={canDownload ? 'nt-btn' : 'nt-btn opacity-70'}
      onClick={onClick}
      disabled={busy}
      title={canDownload ? t('pdf.download') : t('pro.upgrade_hint')}
    >
      <DownloadIcon size={14} />
      {busy ? t('section.generating') : t('pdf.download')}
      {!canDownload && (
        <span className="ml-1 text-[9px] uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 px-1 rounded">
          pro
        </span>
      )}
    </button>
  );
}

