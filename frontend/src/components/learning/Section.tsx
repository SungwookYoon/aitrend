import { type ReactNode } from 'react';

export function Section({
  id,
  icon,
  title,
  count,
  action,
  children,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  count?: number | string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20">
      <div className="flex items-center justify-between mb-3 mt-6">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-5 h-5 text-notion-accent">
            {icon}
          </span>
          <span>{title}</span>
          {count != null && (
            <span className="text-xs text-notion-sub font-normal">({count})</span>
          )}
        </h2>
        {action}
      </div>
      <div className="border-t border-notion-border pt-4">{children}</div>
    </section>
  );
}
