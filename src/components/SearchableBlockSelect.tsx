import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { getBlockMeta } from '../core/blockCatalog';
import { normalizeBlockId } from '../core/blockStates';

export interface BlockOption {
  blockId: string;
  name: string;
  color: string;
  category: string;
  quantity?: number;
}

interface SearchableBlockSelectProps {
  value: string;
  onChange: (blockId: string) => void;
  options: BlockOption[];
  placeholder?: string;
  allowCustom?: boolean;
  emptyLabel?: string;
  disabled?: boolean;
  compact?: boolean;
  accent?: 'emerald' | 'cyan' | 'rose';
}

export function SearchableBlockSelect({
  value,
  onChange,
  options,
  placeholder = 'Select block...',
  allowCustom = false,
  emptyLabel = 'No matching blocks',
  disabled = false,
  compact = false,
  accent = 'emerald',
}: SearchableBlockSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    if (open) {
      document.addEventListener('mousedown', onDocClick);
      document.addEventListener('keydown', onKey);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.blockId.toLowerCase().includes(q) ||
        o.category.toLowerCase().includes(q)
    );
  }, [options, query]);

  const selectedOption = useMemo(() => {
    if (!value) return null;
    const norm = normalizeBlockId(value);
    const match = options.find((o) => o.blockId === norm);
    if (match) return match;
    const meta = getBlockMeta(norm);
    return {
      blockId: norm,
      name: meta.name,
      color: meta.color,
      category: meta.category,
    };
  }, [value, options]);

  const customCandidate = useMemo(() => {
    if (!allowCustom) return null;
    const q = query.trim().toLowerCase();
    if (!q) return null;
    const norm = normalizeBlockId(q);
    if (options.some((o) => o.blockId === norm)) return null;
    if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(norm)) return null;
    return norm;
  }, [allowCustom, query, options]);

  const focusRing =
    accent === 'cyan'
      ? 'border-cyan-500/60 ring-1 ring-cyan-500/30'
      : accent === 'rose'
        ? 'border-rose-500/60 ring-1 ring-rose-500/30'
        : 'border-emerald-500/60 ring-1 ring-emerald-500/30';

  const handleSelect = (blockId: string) => {
    onChange(blockId);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={wrapRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-slate-950/90 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2.5 text-sm'
        } ${open ? focusRing : 'border-slate-700/90 hover:border-slate-600'}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span
            className={`${
              compact ? 'h-4 w-4' : 'h-5 w-5'
            } shrink-0 rounded border border-white/20 shadow-inner`}
            style={{
              backgroundColor: selectedOption ? selectedOption.color : '#1e293b',
            }}
          />
          {selectedOption ? (
            <div className="flex min-w-0 flex-1 items-baseline justify-between gap-2">
              <div className="min-w-0">
                <span className="block truncate font-semibold text-white">
                  {selectedOption.name}
                </span>
                {!compact && (
                  <span className="block truncate font-mono text-[10px] text-slate-400">
                    {selectedOption.blockId}
                  </span>
                )}
              </div>
              {selectedOption.quantity !== undefined && (
                <span className="shrink-0 rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                  {selectedOption.quantity.toLocaleString()}
                </span>
              )}
            </div>
          ) : (
            <span className="truncate text-slate-500">{placeholder}</span>
          )}
        </div>

        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
            open ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-slate-700 bg-[#0d131d] shadow-2xl shadow-black/70 animate-fadeIn">
          {/* Sticky Search Input */}
          <div className="relative border-b border-slate-800 p-2">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                allowCustom
                  ? 'Search or type minecraft:block_id...'
                  : 'Search block name or ID...'
              }
              className="w-full rounded-lg border border-slate-800 bg-slate-950 py-1.5 pr-7 pl-8 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500/50"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute top-1/2 right-4 -translate-y-1/2 text-slate-500 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-60 overflow-y-auto p-1.5">
            {customCandidate && (
              <button
                type="button"
                onClick={() => handleSelect(customCandidate)}
                className="mb-1 flex w-full items-center justify-between gap-2 rounded-lg border border-dashed border-cyan-500/40 bg-cyan-500/10 px-2.5 py-2 text-left text-xs text-cyan-200 transition hover:bg-cyan-500/20"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-4 w-4 shrink-0 rounded border border-white/20"
                    style={{ backgroundColor: getBlockMeta(customCandidate).color }}
                  />
                  <span className="truncate font-mono">Use custom: {customCandidate}</span>
                </div>
                <span className="shrink-0 text-[10px] font-semibold uppercase text-cyan-300">
                  Add
                </span>
              </button>
            )}

            {filtered.length === 0 && !customCandidate ? (
              <div className="py-6 text-center text-xs text-slate-500">{emptyLabel}</div>
            ) : (
              filtered.map((opt) => {
                const isActive = value && normalizeBlockId(value) === opt.blockId;
                return (
                  <button
                    key={opt.blockId}
                    type="button"
                    onClick={() => handleSelect(opt.blockId)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition ${
                      isActive
                        ? 'bg-emerald-500/15 text-emerald-200'
                        : 'text-slate-200 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-4 w-4 shrink-0 rounded border border-white/20"
                        style={{ backgroundColor: opt.color }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">{opt.name}</p>
                        <p className="truncate font-mono text-[10px] text-slate-400">
                          {opt.blockId}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {opt.quantity !== undefined && opt.quantity > 0 && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                          {opt.quantity.toLocaleString()}
                        </span>
                      )}
                      {isActive && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
