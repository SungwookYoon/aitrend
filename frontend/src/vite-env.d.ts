/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ADSENSE_CLIENT?: string;
  readonly VITE_ADSENSE_SLOT_HOME?: string;
  readonly VITE_ADSENSE_SLOT_VIDEO?: string;
  readonly VITE_ADSENSE_SLOT_CHANNEL?: string;
  readonly VITE_ADSENSE_SLOT_TRENDS?: string;
  readonly VITE_BMC_USERNAME?: string;
  readonly VITE_KAKAOPAY_URL?: string;
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
