import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StepItem } from '../api/client';
import { useActiveIndex, useSeekToIndex } from '../hooks/useActiveIndex';
import { CloseIcon, StepsIcon } from './icons';

const REMOTE_KEY = 'aitrend.remote.steps';

export function useStepsRemoteVisible(): [boolean, (v: boolean) => void] {
  const [visible, setVisibleState] = useState<boolean>(
    () => localStorage.getItem(REMOTE_KEY) === '1'
  );
  const setVisible = (v: boolean) => {
    setVisibleState(v);
    localStorage.setItem(REMOTE_KEY, v ? '1' : '0');
  };
  return [visible, setVisible];
}

/**
 * Floating mini-controller for navigating learning steps while watching.
 *
 * Positioned bottom-left so it doesn't collide with the GlobalPlayer PiP
 * (bottom-right). Hidden by default; user toggles on/off and the choice
 * is persisted across sessions.
 */
export function StepsRemote({
  steps,
  videoId,
  onClose,
}: {
  steps: StepItem[];
  videoId?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const activeIdx = useActiveIndex(steps.length, videoId);
  const seek = useSeekToIndex(steps.length, videoId);

  if (!steps.length) return null;

  return (
    <div
      className="fixed bottom-4 left-4 z-40 w-64 rounded-xl bg-white border border-notion-border shadow-2xl overflow-hidden"
      role="region"
      aria-label="learning steps remote"
    >
      <header className="flex items-center justify-between px-3 py-2 border-b border-notion-border bg-notion-softbg/60">
        <div className="flex items-center gap-1.5">
          <StepsIcon size={14} className="text-notion-accent" />
          <span className="text-[11px] uppercase tracking-wider font-semibold text-notion-fg">
            {t('remote.steps_title')}
          </span>
        </div>
        <button
          onClick={onClose}
          aria-label="close"
          className="p-0.5 rounded hover:bg-notion-hover text-notion-sub hover:text-notion-fg"
        >
          <CloseIcon size={14} />
        </button>
      </header>
      <ol className="max-h-[40vh] overflow-y-auto py-1">
        {steps.map((s, i) => {
          const active = i === activeIdx;
          return (
            <li key={s.n}>
              <button
                onClick={() => seek(i)}
                className={`w-full flex items-start gap-2 text-left px-3 py-1.5 text-sm transition-colors ${
                  active
                    ? 'bg-amber-50/70 text-notion-fg'
                    : 'text-notion-fg/85 hover:bg-notion-hover'
                }`}
              >
                <span
                  className={`shrink-0 w-5 h-5 rounded-full text-[10px] font-semibold flex items-center justify-center ${
                    active ? 'bg-notion-accent text-white' : 'bg-notion-softbg text-notion-sub'
                  }`}
                >
                  {s.n}
                </span>
                <span className="flex-1 leading-snug line-clamp-2">{s.title}</span>
                {active && (
                  <span className="text-[9px] uppercase tracking-wider text-notion-accent font-bold mt-0.5">
                    NOW
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
