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
 *
 * Multilingual: picks up the active i18n language and routes to the matching
 * installed voice (Korean / English / Japanese). When a `lang` prop is passed
 * explicitly it overrides the i18n language — useful for reading the original
 * source text aloud while the UI is in a different language.
 */
export function SpeakButton({
  text,
  label,
  lang: forcedLang,
}: {
  text: string;
  label?: string;
  lang?: Lang;
}) {
  const { t, i18n } = useTranslation();
  const tts = useTTS();
  if (!tts.supported) return null;

  const lang: Lang = forcedLang ?? resolveLang(i18n.resolvedLanguage);
  const voice = tts.voiceByLang[lang];
  // No voice for this language at all — most often Linux + Chromium without
  // Google's cloud voices loaded. Hide rather than play robotic eSpeak.
  if (!voice) return null;

  const onClick = () => {
    if (tts.speaking && !tts.paused) {
      tts.pause();
    } else if (tts.paused) {
      tts.resume();
    } else {
      tts.speak(text, lang);
    }
  };

  // Tooltip exposes the picked voice — useful for debugging quality issues
  // ("why does my Korean sound robotic?" → check which voice is selected)
  const titleBase = tts.speaking && !tts.paused ? t('tts.pause') : t('tts.play');
  const titleSuffix = `${voice.name} (${voice.lang})`;

  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-notion-border text-xs hover:bg-notion-hover transition-colors"
        aria-label={tts.speaking && !tts.paused ? 'pause' : 'play'}
        title={`${titleBase} — ${titleSuffix}`}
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
