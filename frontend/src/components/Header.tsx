import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LanguageToggle } from './LanguageToggle';
import {
  TrendUpIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  MenuIcon,
  CloseIcon,
} from './icons';

export function Header({
  mock,
  sidebarCollapsed,
  onToggleSidebar,
}: {
  mock?: { youtube: boolean; claude: boolean; kie: boolean };
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <header className="h-14 shrink-0 border-b border-notion-border bg-white/80 backdrop-blur-sm sticky top-0 z-50 flex items-center px-4 justify-between">
      <div className="flex items-center gap-2">
        {/* Desktop only: collapse/expand the inline sidebar at the left */}
        {onToggleSidebar && (
          <button
            onClick={onToggleSidebar}
            aria-label={sidebarCollapsed ? 'Open sidebar' : 'Close sidebar'}
            className="hidden md:inline-flex p-1.5 rounded-md hover:bg-notion-hover text-notion-sub hover:text-notion-fg transition-colors"
          >
            {sidebarCollapsed ? <PanelLeftOpenIcon size={18} /> : <PanelLeftCloseIcon size={18} />}
          </button>
        )}
        <Link to="/" className="flex items-center gap-2 group">
          <span className="w-7 h-7 rounded-md bg-notion-accent text-white flex items-center justify-center group-hover:rotate-12 transition-transform">
            <TrendUpIcon size={16} />
          </span>
          <span className="font-bold text-[15px] tracking-tight">{t('app.title')}</span>
          <span className="text-xs text-notion-sub hidden md:inline">{t('app.subtitle')}</span>
        </Link>
      </div>
      <div className="flex items-center gap-2">
        {mock && (mock.youtube || mock.claude || mock.kie) && (
          <span className="text-xs px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
            mock: {[mock.youtube && 'YT', mock.claude && 'Claude', mock.kie && 'Kie'].filter(Boolean).join('·')}
          </span>
        )}
        <LanguageToggle />
        {/* Mobile only: hamburger that toggles a top drop-down menu at the right */}
        {onToggleSidebar && (
          <button
            onClick={onToggleSidebar}
            aria-label={sidebarCollapsed ? 'Open menu' : 'Close menu'}
            aria-expanded={!sidebarCollapsed}
            className="md:hidden p-1.5 rounded-md hover:bg-notion-hover text-notion-fg transition-colors"
          >
            {sidebarCollapsed ? <MenuIcon size={20} /> : <CloseIcon size={20} />}
          </button>
        )}
      </div>
    </header>
  );
}
