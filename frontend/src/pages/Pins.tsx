import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type Video } from '../api/client';
import { VideoCard } from '../components/VideoCard';

export function PinsPage() {
  const { t } = useTranslation();
  const [pins, setPins] = useState<Video[]>([]);

  useEffect(() => {
    api.pins.list().then((r) => setPins(r.pins));
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
      <h1 className="text-xl font-semibold mb-5">{t('nav.pins')}</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {pins.map((v) => (
          <VideoCard key={v.id} video={v} />
        ))}
      </div>
      {!pins.length && <div className="text-sm text-notion-sub">{t('common.empty')}</div>}
    </div>
  );
}
