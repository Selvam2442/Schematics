import type { ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';

interface AccordionSectionProps {
  id: string;
  title: string;
  icon: LucideIcon;
  iconColor?: string;
  summary: ReactNode;
  badge?: ReactNode;
  isOpen: boolean;
  onToggle: (id: string) => void;
  children: ReactNode;
  accentBorder?: string;
  rightSlot?: ReactNode;
}

export function AccordionSection({
  id,
  title,
  icon: Icon,
  iconColor = 'text-emerald-400',
  summary,
  badge,
  isOpen,
  onToggle,
  children,
  accentBorder = 'border-emerald-500/35',
  rightSlot,
}: AccordionSectionProps) {
  return (
    <section
      id={`section-${id}`}
      className={`overflow-hidden rounded-2xl border bg-[#0d121b] transition-colors duration-200 ${
        isOpen ? accentBorder : 'border-slate-800/80 hover:border-slate-700/90'
      }`}
    >
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        onClick={() => onToggle(id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle(id);
          }
        }}
        className="flex cursor-pointer select-none items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-slate-900/50 sm:px-5"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
              isOpen
                ? 'border-emerald-500/30 bg-emerald-500/10'
                : 'border-slate-800 bg-slate-900/70'
            }`}
          >
            <Icon className={`h-4 w-4 ${iconColor}`} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-white">{title}</h3>
              {badge}
            </div>
            <div className="mt-0.5 truncate text-xs text-slate-400">{summary}</div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {rightSlot && (
            <div
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              {rightSlot}
            </div>
          )}
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/60 text-slate-400 transition-transform duration-200 ${
              isOpen ? 'rotate-180 border-emerald-500/30 text-emerald-300' : ''
            }`}
          >
            <ChevronDown className="h-4 w-4" />
          </div>
        </div>
      </div>

      {/* Smooth CSS grid-template-rows collapse animation */}
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
          isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className="border-t border-slate-800/80 p-4 sm:p-5">{children}</div>
        </div>
      </div>
    </section>
  );
}
