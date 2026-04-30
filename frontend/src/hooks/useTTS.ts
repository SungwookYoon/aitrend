import { useEffect, useState } from 'react';

type Lang = 'ko' | 'en' | 'ja';

const LANG_TO_BCP47: Record<Lang, string> = {
  ko: 'ko-KR',
  en: 'en-US',
  ja: 'ja-JP',
};

/**
 * Thin wrapper around the browser's SpeechSynthesis API. Free, no API key.
 * Voice quality depends on the OS — Chrome/Edge on Windows ships decent
 * en-US/ko-KR/ja-JP voices; mobile Safari/Chrome use the system voices.
 *
 * Use case: an English-reading visitor sees the page translated to English
 * (via our cached Claude translation) and can press "Listen" to have the
 * summary read aloud in en-US. No backend traffic.
 */
export function useTTS() {
  const supported =
    typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);

  // Some browsers (Chrome) cap utterances at ~15s and the boundary event lies;
  // we poll the engine state to keep our UI in sync.
  useEffect(() => {
    if (!supported) return;
    const id = window.setInterval(() => {
      const synth = window.speechSynthesis;
      const isSpeaking = synth.speaking;
      const isPaused = synth.paused;
      setSpeaking(isSpeaking);
      setPaused(isPaused);
    }, 300);
    return () => window.clearInterval(id);
  }, [supported]);

  function speak(text: string, lang: Lang = 'ko', rate = 1.0) {
    if (!supported || !text.trim()) return;
    const synth = window.speechSynthesis;
    synth.cancel(); // stop any prior utterance
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANG_TO_BCP47[lang];
    u.rate = rate;
    u.pitch = 1.0;
    // Pick a voice that matches the requested language if available.
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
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

  return { supported, speaking, paused, speak, pause, resume, stop };
}
