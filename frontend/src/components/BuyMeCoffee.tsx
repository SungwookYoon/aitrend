import { useTranslation } from 'react-i18next';

const BMC_USERNAME = (import.meta.env.VITE_BMC_USERNAME as string | undefined) || '';

export function BuyMeCoffee({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  if (!BMC_USERNAME) return null;
  const href = `https://www.buymeacoffee.com/${BMC_USERNAME}`;

  if (compact) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="flex items-center justify-center gap-1.5 w-full px-3 py-1.5 rounded-md bg-[#FFDD00] text-[#0d0c22] text-xs font-semibold hover:brightness-95 transition"
        aria-label="Buy me a coffee"
      >
        <CoffeeMark />
        <span>{t('bmc.tip')}</span>
      </a>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FFDD00] text-[#0d0c22] font-semibold hover:brightness-95 transition shadow-sm"
    >
      <CoffeeMark />
      <span>{t('bmc.cta')}</span>
    </a>
  );
}

function CoffeeMark() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M17 8h1a4 4 0 0 1 0 8h-1" />
      <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
      <line x1="6" y1="2" x2="6" y2="4" />
      <line x1="10" y1="2" x2="10" y2="4" />
      <line x1="14" y1="2" x2="14" y2="4" />
    </svg>
  );
}
