import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, type Video } from '../api/client';
import { DownloadIcon, ReportIcon, WebtoonIcon } from '../components/icons';

type Style = 'webtoon' | 'manga' | 'sketch';
type Panels = 1 | 2 | 4;

export function ReportPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const [videos, setVideos] = useState<Video[]>([]);
  const [selected, setSelected] = useState<Set<string>>(
    new Set(params.get('selected') ? [params.get('selected') as string] : [])
  );
  const [title, setTitle] = useState('');
  useEffect(() => {
    if (!title) {
      const today = new Date().toISOString().slice(0, 10);
      setTitle(t('report.default_title', { date: today }));
    }
  }, []);
  const [includeWebtoon, setIncludeWebtoon] = useState(true);
  const [panels, setPanels] = useState<Panels>(2);
  const [style, setStyle] = useState<Style>('webtoon');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    api.videos.list({ limit: 50 }).then((r) => setVideos(r.videos));
  }, []);

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const ids = useMemo(() => [...selected], [selected]);

  async function download(format: 'md' | 'pdf') {
    if (!ids.length) return alert(t('report.empty_selection'));
    setBusy(true);
    try {
      await api.report.download({
        title,
        videoIds: ids,
        format,
        includeWebtoon,
        panelsPerVideo: panels,
        style,
      });
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function doPreview() {
    if (!ids.length) return alert(t('report.empty_selection'));
    setBusy(true);
    try {
      const r = await api.report.preview({
        title,
        videoIds: ids,
        includeWebtoon,
        panelsPerVideo: panels,
        style,
      });
      setPreview(r.markdown);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto p-6">
      <h1 className="text-xl font-semibold mb-5 flex items-center gap-2">
        <ReportIcon size={20} />
        {t('report.title')}
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <label className="block text-xs text-notion-sub mb-1">{t('report.report_title')}</label>
          <input
            className="nt-input mb-4"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div className="text-xs text-notion-sub mb-1">{t('report.include_videos')}</div>
          <div className="border border-notion-border rounded max-h-80 overflow-y-auto bg-white">
            {videos.map((v) => (
              <label
                key={v.id}
                className="flex items-start gap-2 p-2 text-sm border-b border-notion-border last:border-0 hover:bg-notion-hover cursor-pointer"
              >
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={selected.has(v.id)}
                  onChange={() => toggle(v.id)}
                />
                <div className="flex-1 min-w-0">
                  <div className="line-clamp-1">{v.title}</div>
                  <div className="text-xs text-notion-sub">
                    {v.channel_title} · {v.published_at?.slice(0, 10)}
                  </div>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div>
          <div className="text-xs text-notion-sub mb-1">{t('report.options')}</div>
          <div className="border border-notion-border rounded bg-white p-4 space-y-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={includeWebtoon}
                onChange={(e) => setIncludeWebtoon(e.target.checked)}
              />
              <WebtoonIcon size={16} />
              {t('report.include_webtoon')}
            </label>

            {includeWebtoon && (
              <>
                <div className="text-sm">
                  <div className="text-xs text-notion-sub mb-1">{t('report.panels_per_video')}</div>
                  <div className="flex gap-2">
                    {[1, 2, 4].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={n === panels ? 'nt-btn-primary' : 'nt-btn'}
                        onClick={() => setPanels(n as Panels)}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="text-sm">
                  <div className="text-xs text-notion-sub mb-1">{t('report.style')}</div>
                  <div className="flex flex-wrap gap-2">
                    {(['webtoon', 'manga', 'sketch'] as Style[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={s === style ? 'nt-btn-primary' : 'nt-btn'}
                        onClick={() => setStyle(s)}
                      >
                        {t(`report.style.${s}`)}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="mt-4 flex gap-2 justify-end">
            <button className="nt-btn" disabled={busy} onClick={doPreview}>
              {t('common.preview')}
            </button>
            <button className="nt-btn" disabled={busy} onClick={() => download('md')}>
              <DownloadIcon size={14} />
              {t('report.generate_md')}
            </button>
            <button className="nt-btn-primary" disabled={busy} onClick={() => download('pdf')}>
              <DownloadIcon size={14} />
              {t('report.generate_pdf')}
            </button>
          </div>
        </div>
      </div>

      {preview && (
        <section className="mt-8">
          <div className="text-xs text-notion-sub mb-2">{t('common.preview')}</div>
          <pre className="whitespace-pre-wrap text-xs bg-notion-softbg p-4 rounded border border-notion-border max-h-[60vh] overflow-y-auto">
            {preview}
          </pre>
        </section>
      )}
    </div>
  );
}
