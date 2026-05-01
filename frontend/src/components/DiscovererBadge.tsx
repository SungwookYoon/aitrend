import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

type Props = {
  userId: string | null | undefined;
  name: string | null | undefined;
  picture: string | null | undefined;
  /** When true, render the compact inline pill (used on cards). */
  compact?: boolean;
  className?: string;
};

/**
 * Visual credit for the user who first surfaced a video or channel on the
 * platform. Clickable — links to that user's discoverer profile page.
 *
 * Shows a system-seed fallback when discovery isn't attributed to a user
 * (the initial 14 channels were planted by setup, so we say "ductube team").
 */
export function DiscovererBadge({ userId, name, picture, compact, className = '' }: Props) {
  const { t } = useTranslation();

  if (!userId) {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] text-notion-sub ${className}`}
        title={t('discoverer.system_tooltip') ?? ''}
      >
        <TrophySvg size={12} />
        <span>{t('discoverer.system')}</span>
      </span>
    );
  }

  const display = name || t('discoverer.anon');

  if (compact) {
    return (
      <Link
        to={`/discoverers/${userId}`}
        className={`inline-flex items-center gap-1 text-[11px] text-amber-700 hover:underline ${className}`}
      >
        <TrophySvg size={12} />
        <span className="truncate max-w-[8rem]">{display}</span>
      </Link>
    );
  }

  return (
    <Link
      to={`/discoverers/${userId}`}
      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs hover:bg-amber-100 transition-colors ${className}`}
    >
      {picture ? (
        <img
          src={picture}
          alt=""
          className="w-4 h-4 rounded-full"
          referrerPolicy="no-referrer"
        />
      ) : (
        <TrophySvg size={12} />
      )}
      <span className="font-medium">
        {t('discoverer.label')}
      </span>
      <span className="font-semibold">{display}</span>
    </Link>
  );
}

function TrophySvg({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M17 4h3v3a3 3 0 0 1-3 3M7 4H4v3a3 3 0 0 0 3 3" />
    </svg>
  );
}
