import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type Summary } from '../api/client';
import { RefreshIcon, LightbulbIcon } from './icons';
import { useAuthStore } from '../store/authStore';
import { SpeakButton } from './SpeakButton';
import { PhasedProgress, Spinner } from './Loading';

export function SummaryPanel({ videoId }: { videoId: string }) {
  const { t } = useTranslation();
  const isAdmin = useAuthStore((s) => s.user?.isAdmin ?? false);
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  async function load() {
    setLoading(true);
    try {
      const r = await api.videos.summary(videoId);
      setData(r);
    } finally {
      setLoading(false);
    }
  }
  async function refresh() {
    setLoading(true);
    try {
      const r = await api.videos.refreshSummary(videoId);
      setData(r);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, [videoId]);

  // Concatenate everything readable into one TTS payload (curator note → one-line → bullets)
  const speakText = data
    ? [
        data.curatorNote ?? '',
        data.oneLine,
        ...data.bullets,
      ]
        .filter(Boolean)
        .join('. ')
    : '';

  return (
    <section>
      <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
        <h2 className="text-base font-semibold">{t('video.summary')}</h2>
        <div className="flex items-center gap-1.5">
          {speakText && <SpeakButton text={speakText} />}
          <button className="nt-btn text-xs" onClick={refresh} disabled={loading}>
            {loading ? <Spinner size={14} /> : <RefreshIcon size={14} />}
            {t('common.refresh')}
          </button>
        </div>
      </div>
      {loading && !data && (
        <PhasedProgress
          className="my-4"
          phases={[
            t('summary.phase.transcript'),
            t('summary.phase.summarize'),
            t('summary.phase.outline'),
            t('summary.phase.almost'),
          ]}
        />
      )}
      {data && (
        <>
          {/* Editor's note — visible to everyone, editable by admin */}
          {(data.curatorNote || isAdmin) && (
            <div className="mb-3 rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-amber-700 font-bold mb-1">
                {t('curator.label')}
              </div>
              {editingNote ? (
                <div>
                  <textarea
                    className="w-full text-sm bg-white border border-amber-200 rounded px-2 py-1 leading-relaxed"
                    rows={2}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder={t('curator.placeholder') ?? ''}
                    maxLength={1000}
                  />
                  <div className="flex justify-end gap-1 mt-1">
                    <button
                      className="nt-btn text-xs"
                      onClick={() => {
                        setEditingNote(false);
                        setNoteDraft(data.curatorNote ?? '');
                      }}
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      className="nt-btn-primary text-xs"
                      onClick={async () => {
                        try {
                          await api.videos.setCuratorNote(videoId, noteDraft);
                          setData({ ...data, curatorNote: noteDraft || null });
                          setEditingNote(false);
                        } catch (e) {
                          alert((e as Error).message);
                        }
                      }}
                    >
                      {t('common.save') ?? 'Save'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2">
                  <p className="text-sm leading-relaxed text-notion-fg flex-1">
                    {data.curatorNote || (
                      <span className="text-notion-sub italic">
                        {t('curator.empty_admin')}
                      </span>
                    )}
                  </p>
                  {isAdmin && (
                    <button
                      className="text-[10px] text-amber-700 hover:underline shrink-0"
                      onClick={() => {
                        setNoteDraft(data.curatorNote ?? '');
                        setEditingNote(true);
                      }}
                    >
                      {t('common.edit') ?? 'Edit'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="bg-notion-hover border-l-2 border-notion-accent p-3 rounded mb-3">
            <div className="text-xs text-notion-sub mb-1">{t('video.one_line')}</div>
            <div className="text-sm leading-relaxed flex items-start gap-2">
              <LightbulbIcon size={16} className="text-notion-accent mt-0.5 shrink-0" />
              <span>{data.oneLine}</span>
            </div>
          </div>
          <div className="mb-3">
            <div className="text-xs text-notion-sub mb-1">{t('video.bullets')}</div>
            <ul className="space-y-1.5">
              {data.bullets.map((b, i) => (
                <li key={i} className="text-sm leading-relaxed flex">
                  <span className="text-notion-sub mr-2">•</span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="text-xs text-notion-sub mb-1">{t('video.keywords')}</div>
            <div>
              {data.keywords.map((k) => (
                <span key={k} className="nt-chip">#{k}</span>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
