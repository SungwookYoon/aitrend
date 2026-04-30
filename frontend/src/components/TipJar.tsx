import { useTranslation } from 'react-i18next';
import { BuyMeCoffee } from './BuyMeCoffee';
import { KakaoPay } from './KakaoPay';

const HAS_BMC = Boolean(import.meta.env.VITE_BMC_USERNAME);
const HAS_KAKAOPAY = Boolean(import.meta.env.VITE_KAKAOPAY_URL);

/**
 * Picks the most appropriate tipping provider based on the user's UI language:
 *   - Korean UI + KakaoPay configured → KakaoPay (much higher conversion in KR)
 *   - Anything else (or KakaoPay missing) → Buy Me a Coffee (global)
 *   - Neither configured → renders nothing
 *
 * The user's choice of explicit language toggle isn't required — UI language
 * is enough signal for which payment rail they prefer.
 */
export function TipJar({ compact = false }: { compact?: boolean }) {
  const { i18n } = useTranslation();
  const isKorean = i18n.resolvedLanguage?.startsWith('ko') ?? false;

  if (isKorean && HAS_KAKAOPAY) {
    return <KakaoPay compact={compact} />;
  }
  if (HAS_BMC) {
    return <BuyMeCoffee compact={compact} />;
  }
  // Fall back to whichever is configured.
  if (HAS_KAKAOPAY) return <KakaoPay compact={compact} />;
  return null;
}
