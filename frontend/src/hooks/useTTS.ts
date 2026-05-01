import { useEffect, useMemo, useState } from 'react';

type Lang = 'ko' | 'en' | 'ja';

const LANG_TO_BCP47: Record<Lang, string> = {
  ko: 'ko-KR',
  en: 'en-US',
  ja: 'ja-JP',
};

// Voice quality heuristic. Browser TTS quality varies wildly: Google/Microsoft
// neural voices sound natural, while default OS fallbacks (e.g. eSpeak on Linux,
// Microsoft "Heami" on older Windows) sound robotic. We rank candidate voices
// by name keywords and BCP-47 match strength, then pick the best.
const QUALITY_KEYWORDS: Record<Lang, string[]> = {
  // Korean: Google's "한국의" voice and Microsoft's neural "Sun-Hi" / "InJoon" are best
  ko: ['google', 'sun-hi', 'injoon', 'natural', 'neural', 'yuna'],
  // English: Google US, Microsoft Aria/Jenny/Guy, Apple Samantha
  en: ['google us', 'aria', 'jenny', 'guy', 'samantha', 'natural', 'neural', 'google'],
  // Japanese: Google's 日本語 voice, Microsoft Nanami/Keita, Apple Kyoko
  ja: ['google', 'nanami', 'keita', 'mizuki', 'kyoko', 'natural', 'neural'],
};

function pickBestVoice(voices: SpeechSynthesisVoice[], lang: Lang): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const target = LANG_TO_BCP47[lang].toLowerCase();
  const targetPrefix = lang.toLowerCase();
  const keywords = QUALITY_KEYWORDS[lang];

  // Score each voice: exact lang match wins over prefix match; keyword bonus on top.
  const scored = voices
    .map((v) => {
      const vlang = v.lang.toLowerCase();
      const vname = v.name.toLowerCase();
      let score = 0;
      if (vlang === target) score += 100;
      else if (vlang.startsWith(targetPrefix)) score += 50;
      else return null; // wrong language entirely
      for (let i = 0; i < keywords.length; i++) {
        if (vname.includes(keywords[i])) {
          // Earlier keywords (higher quality) score more
          score += keywords.length - i;
        }
      }
      // Local voices (installed on device) feel more reliable than cloud-only.
      if (v.localService) score += 1;
      return { voice: v, score };
    })
    .filter((x): x is { voice: SpeechSynthesisVoice; score: number } => x != null)
    .sort((a, b) => b.score - a.score);

  return scored[0]?.voice ?? null;
}

/**
 * Thin wrapper around the browser's SpeechSynthesis API. Free, no API key.
 *
 * Multilingual: caller passes a Lang; the hook picks the best matching voice
 * installed on the user's device. Quality varies — Chrome ships Google's
 * cloud-based ko-KR / ja-JP / en-US voices and they sound great. Safari uses
 * the OS voices (good on macOS/iOS, decent on Windows). Linux + ungoogled
 * Chromium often fall back to robotic eSpeak; we still play it but it's the
 * worst case.
 *
 * Voiceschanged race: Chrome populates voices asynchronously after page load,
 * so getVoices() returns [] on the very first call. We listen to the
 * voiceschanged event and refresh the cache when it fires.
 */
export function useTTS() {
  const supported =
    typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  // Subscribe to voiceschanged — Chrome fires this after the cloud voice list
  // arrives, ~100ms after page load. We re-pull on every fire because the OS
  // may install/remove voices at runtime (rare but cheap to re-cache).
  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const refresh = () => setVoices(synth.getVoices());
    refresh();
    synth.addEventListener('voiceschanged', refresh);
    return () => synth.removeEventListener('voiceschanged', refresh);
  }, [supported]);

  // Some browsers (Chrome) cap utterances at ~15s and the boundary event lies;
  // we poll the engine state to keep our UI in sync.
  useEffect(() => {
    if (!supported) return;
    const id = window.setInterval(() => {
      const synth = window.speechSynthesis;
      setSpeaking(synth.speaking);
      setPaused(synth.paused);
    }, 300);
    return () => window.clearInterval(id);
  }, [supported]);

  // Pre-compute the best voice per language so speak() is O(1).
  const voiceByLang = useMemo<Record<Lang, SpeechSynthesisVoice | null>>(
    () => ({
      ko: pickBestVoice(voices, 'ko'),
      en: pickBestVoice(voices, 'en'),
      ja: pickBestVoice(voices, 'ja'),
    }),
    [voices]
  );

  /**
   * Returns true when the requested language has *any* installed voice. Lets
   * the UI degrade gracefully (e.g. hide the speak button if user only has
   * English voices but is reading a Korean page).
   */
  function hasVoice(lang: Lang): boolean {
    return voiceByLang[lang] != null;
  }

  function speak(text: string, lang: Lang = 'ko', rate = 1.0) {
    if (!supported || !text.trim()) return;
    const synth = window.speechSynthesis;
    synth.cancel(); // stop any prior utterance
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANG_TO_BCP47[lang];
    u.rate = rate;
    u.pitch = 1.0;
    const voice = voiceByLang[lang];
    if (voice) u.voice = voice;
    setSpeaking(true);
    setPaused(false);
    synth.speak(u);
  }

  function pause() {
    if (!supported) return;
    window.speechSynthesis.pause();
    setPaused(true);
  }

  function resume() {
    if (!supported) return;
    window.speechSynthesis.resume();
    setPaused(false);
  }

  function stop() {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
    setPaused(false);
  }

  return { supported, speaking, paused, speak, pause, resume, stop, hasVoice, voiceByLang };
}
