import { useEffect, useRef } from 'react';

const CLIENT = (import.meta.env.VITE_ADSENSE_CLIENT as string | undefined) || '';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

let scriptInjected = false;
function ensureAdsenseScript() {
  if (!CLIENT) return;
  if (scriptInjected) return;
  if (document.querySelector('script[data-aitrend-adsense]')) {
    scriptInjected = true;
    return;
  }
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`;
  s.crossOrigin = 'anonymous';
  s.dataset.aitrendAdsense = '1';
  document.head.appendChild(s);
  scriptInjected = true;
}

type Format = 'auto' | 'fluid' | 'rectangle' | 'horizontal' | 'vertical';

type AdSlotProps = {
  /** AdSense ad unit slot id (data-ad-slot). */
  slot?: string;
  /** AdSense layout key, used when format=fluid. */
  layoutKey?: string;
  format?: Format;
  responsive?: boolean;
  /** Show small "광고" label above the slot. */
  label?: boolean;
  /** Optional extra wrapper className. */
  className?: string;
  /** Minimum height to reserve, prevents CLS while ad loads. */
  minHeight?: number;
};

export function AdSlot({
  slot,
  layoutKey,
  format = 'auto',
  responsive = true,
  label = true,
  className = '',
  minHeight = 90,
}: AdSlotProps) {
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!CLIENT) return;
    ensureAdsenseScript();
    if (pushedRef.current) return;
    pushedRef.current = true;
    // adsbygoogle.push triggers an ad fill on the most recently inserted <ins>
    const t = window.setTimeout(() => {
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        /* swallow — ad blocker, network, etc. */
      }
    }, 100);
    return () => window.clearTimeout(t);
  }, []);

  if (!CLIENT) {
    return (
      <div
        className={`my-4 rounded-lg border border-dashed border-notion-border bg-notion-softbg/40 text-center px-4 py-6 ${className}`}
        style={{ minHeight }}
        aria-label="ad placeholder"
      >
        <div className="text-[10px] uppercase tracking-wider text-notion-sub mb-1">광고</div>
        <div className="text-xs text-notion-sub">
          AdSense placeholder · set <code className="font-mono">VITE_ADSENSE_CLIENT</code> to enable
        </div>
      </div>
    );
  }

  return (
    <div className={`my-4 ${className}`}>
      {label && (
        <div className="text-[10px] uppercase tracking-wider text-notion-sub mb-1">광고</div>
      )}
      <ins
        className="adsbygoogle"
        style={{ display: 'block', minHeight }}
        data-ad-client={CLIENT}
        data-ad-slot={slot}
        data-ad-layout-key={layoutKey}
        data-ad-format={format}
        data-full-width-responsive={responsive ? 'true' : 'false'}
      />
    </div>
  );
}
