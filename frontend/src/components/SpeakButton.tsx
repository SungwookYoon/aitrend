import { useTranslation } from 'react-i18next';
import { useTTS } from '../hooks/useTTS';
import { PlayIcon, PauseIcon, StopIcon, VolumeIcon } from './icons';

type Lang = 'ko' | 'en' | 'ja';

function resolveLang(code: string | undefined): Lang {
  if (code?.startsWith('en')) return 'en';
  if (code?.startsWith('ja')) return 'ja';
  return 'ko';
}

/**
 * Read-aloud control for any text payload — uses the browser's native
 * SpeechSynthesis (free). Renders a small 3-state button: idle → speaking → paused.
 */
export function SpeakButton({ text, label }: { text: string; label?: string }) {
  const { t, i18n } = useTranslation();
  const tts = useTTS();
  if (!tts.supported) return null;

  const lang = resolveLang(i18n.resolvedLanguage);

  const onClick = () => {
    if (tts.speaking && !tts.paused) {
      tts.pause();
    } else if (tts.paused) {
      tts.resume();
    } else {
      tts.speak(text, lang);
    }
  };

  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-notion-border text-xs hover:bg-notion-hover transition-colors"
        aria-label={tts.speaking && !tts.paused ? 'pause' : 'play'}
        title={tts.speaking && !tts.paused ? t('tts.pause') : t('tts.play')}
      >
        {tts.speaking && !tts.paused ? (
          <PauseIcon size={12} />
        ) : tts.paused ? (
          <PlayIcon size={12} />
        ) : (
          <VolumeIcon size={12} />
        )}
        <span>
          {tts.speaking && !tts.paused
            ? t('tts.pause')
            : tts.paused
              ? t('tts.resume')
              : (label ?? t('tts.listen'))}
        </span>
      </button>
      {(tts.speaking || tts.paused) && (
        <button
          type="button"
          onClick={tts.stop}
          aria-label="stop"
          title={t('tts.stop')}
          className="inline-flex items-center px-1.5 py-1 rounded border border-notion-border text-xs hover:bg-notion-hover"
        >
          <StopIcon size={11} />
        </button>
      )}
    </div>
  );
}
