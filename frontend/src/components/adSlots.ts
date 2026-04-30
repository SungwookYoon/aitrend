// Centralized ad slot mapping. Override per-environment via Vite env vars.
const env = import.meta.env;
export const AD_SLOTS = {
  home: (env.VITE_ADSENSE_SLOT_HOME as string | undefined) || undefined,
  video: (env.VITE_ADSENSE_SLOT_VIDEO as string | undefined) || undefined,
  channel: (env.VITE_ADSENSE_SLOT_CHANNEL as string | undefined) || undefined,
  trends: (env.VITE_ADSENSE_SLOT_TRENDS as string | undefined) || undefined,
};
