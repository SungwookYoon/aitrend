import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../api/client';
import { PageSkeleton } from '../components/Loading';

type Leader = Awaited<ReturnType<typeof api.discoverers.list>>['leaders'][number];
type Award = Leader['awards'][number];

const AWARD_ORDER: Award[] = ['scout', 'curator', 'trendsetter', 'whisperer'];
const AWARD_EMOJI: Record<Award, string> = {
  scout: '🥉',
  curator: '🥈',
  trendsetter: '🥇',
  whisperer: '💎',
};

export function DiscoverersPage() {
  const { t } = useTranslation();
  const [leaders, setLeaders] = useState<Leader[] | null>(null);

  useEffect(() => {
    api.discoverers.list().then((r) => setLeaders(r.leaders)).catch(() => setLeaders([]));
  }, []);

  if (!leaders) return <PageSkeleton />;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">{t('discoverer.title')}</h1>
        <p className="text-sm text-notion-sub mt-1">{t('discoverer.subtitle')}</p>
      </header>

      {leaders.length === 0 ? (
        <div className="rounded-xl border border-dashed border-notion-border bg-notion-softbg/40 p-8 text-center text-sm text-notion-sub">
          {t('discoverer.empty')}
        </div>
      ) : (
        <div className="rounded-xl border border-notion-border bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wider text-notion-sub bg-notion-softbg/50">
              <tr>
                <th className="text-left py-2.5 px-4 w-12">{t('discoverer.col.rank')}</th>
                <th className="text-left py-2.5 px-4">{t('discoverer.col.user')}</th>
                <th className="text-right py-2.5 px-4 w-20">{t('discoverer.col.channels')}</th>
                <th className="text-right py-2.5 px-4 w-20">{t('discoverer.col.videos')}</th>
                <th className="text-left py-2.5 px-4">{t('discoverer.col.awards')}</th>
              </tr>
            </thead>
            <tbody>
              {leaders.map((l, i) => (
                <tr key={l.userId} className="border-t border-notion-border hover:bg-notion-hover">
                  <td className="py-2.5 px-4 font-mono text-notion-sub">{i + 1}</td>
                  <td className="py-2.5 px-4">
                    <Link to={`/discoverers/${l.userId}`} className="flex items-center gap-2 hover:text-notion-accent">
                      {l.picture ? (
                        <img
                          src={l.picture}
                          alt=""
                          className="w-7 h-7 rounded-full"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-notion-softbg" />
                      )}
                      <span className="font-medium">{l.name || t('discoverer.anon')}</span>
                    </Link>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono">{l.channelCount}</td>
                  <td className="py-2.5 px-4 text-right font-mono">{l.videoCount}</td>
                  <td className="py-2.5 px-4">
                    <div className="flex flex-wrap gap-1">
                      {AWARD_ORDER.filter((a) => l.awards.includes(a)).map((a) => (
                        <AwardChip key={a} award={a} />
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AwardChip({ award }: { award: Award }) {
  const { t } = useTranslation();
  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px]"
      title={t(`award.${award}_desc`) ?? ''}
    >
      <span aria-hidden="true">{AWARD_EMOJI[award]}</span>
      <span className="font-medium">{t(`award.${award}`)}</span>
    </span>
  );
}
