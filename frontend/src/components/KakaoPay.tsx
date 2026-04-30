import { useTranslation } from 'react-i18next';

const KAKAOPAY_URL = (import.meta.env.VITE_KAKAOPAY_URL as string | undefined) || '';

export function KakaoPay({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  if (!KAKAOPAY_URL) return null;

  if (compact) {
    return (
      <a
        href={KAKAOPAY_URL}
        target="_blank"
        rel="noreferrer"
        className="flex items-center justify-center gap-1.5 w-full px-3 py-1.5 rounded-md bg-[#FEE500] text-[#3C1E1E] text-xs font-semibold hover:brightness-95 transition"
        aria-label="KakaoPay tip"
      >
        <KakaoMark />
        <span>{t('kakao.tip')}</span>
      </a>
    );
  }

  return (
    <a
      href={KAKAOPAY_URL}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FEE500] text-[#3C1E1E] font-semibold hover:brightness-95 transition shadow-sm"
    >
      <KakaoMark />
      <span>{t('kakao.cta')}</span>
    </a>
  );
}

function KakaoMark() {
  // Simple speech-bubble glyph evoking the Kakao chat bubble shape, in SVG.
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 4c-5 0-9 3.2-9 7.2 0 2.5 1.7 4.7 4.3 6L6 21l3.6-2.2c.8.1 1.6.2 2.4.2 5 0 9-3.2 9-7.2S17 4 12 4Z" />
    </svg>
  );
}
