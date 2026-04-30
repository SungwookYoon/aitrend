import { useEffect, useState, type ReactNode } from 'react';

type TocEntry = { id: string; icon: ReactNode; label: string; meta?: string };

export function TocSidebar({ entries }: { entries: TocEntry[] }) {
  const [active, setActive] = useState<string>('');

  useEffect(() => {
    if (!entries.length) return;
    const observer = new IntersectionObserver(
      (items) => {
        const visible = items
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-30% 0px -60% 0px', threshold: 0 }
    );
    entries.forEach((e) => {
      const el = document.getElementById(e.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [entries]);

  return (
    <nav className="text-sm">
      <ul className="space-y-0.5">
        {entries.map((e) => {
          const isActive = active === e.id;
          return (
            <li key={e.id}>
              <a
                href={`#${e.id}`}
                onClick={(ev) => {
                  ev.preventDefault();
                  document.getElementById(e.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className={`flex items-center gap-2 px-2 py-1.5 rounded transition-colors ${
                  isActive
                    ? 'bg-notion-softbg text-notion-fg'
                    : 'text-notion-sub hover:bg-notion-hover'
                }`}
              >
                <span className="inline-flex w-4 h-4 items-center justify-center shrink-0">
                  {e.icon}
                </span>
                <span className="flex-1 truncate">{e.label}</span>
                {e.meta && <span className="text-xs text-notion-sub font-mono">{e.meta}</span>}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
