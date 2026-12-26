import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
} from 'lucide-react';
import {
  DEFAULT_BOOK_OPTIONS,
  generateBookPages,
  type BookExportOptions,
  type BookPage,
  type BookSpacing,
} from '../core/bookExporter';
import { sortMaterials } from '../core/materialAnalyzer';
import type { SortMode } from '../core/types';
import { useSchematicStore } from '../store/schematicStore';
import { SORT_OPTIONS } from './MaterialPanels';

const LIMIT_PRESETS = [200, 250, 300] as const;

export function MinecraftBookExportPanel() {
  const schematic = useSchematicStore((s) => s.schematic);
  const stats = useSchematicStore((s) => s.stats);
  const materialFilters = useSchematicStore((s) => s.materialFilters);
  const updateMaterialFilters = useSchematicStore((s) => s.updateMaterialFilters);
  const pushToast = useSchematicStore((s) => s.pushToast);
  const downloadTextFile = useSchematicStore((s) => s.downloadTextFile);

  const [options, setOptions] = useState<BookExportOptions>(DEFAULT_BOOK_OPTIONS);
  const [customLimitMode, setCustomLimitMode] = useState(false);
  const [customLimitInput, setCustomLimitInput] = useState('300');
  const [spreadIndex, setSpreadIndex] = useState(0); // desktop 2-page spread index (0 => pages 1 & 2)
  const [singlePageIndex, setSinglePageIndex] = useState(0); // active single page for Copy Current
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Pull directly from the live schematic material list & follow the exact active sort order
  const sortedItems = useMemo(() => {
    if (!stats) return [];
    const base = options.excludeAir
      ? stats.materials.filter((m) => !m.isAir && m.quantity > 0)
      : stats.materials.filter((m) => m.quantity > 0);
    return sortMaterials(base, materialFilters.sortMode);
  }, [stats, options.excludeAir, materialFilters.sortMode]);

  const book = useMemo(
    () => generateBookPages(sortedItems, options),
    [sortedItems, options]
  );

  // Keep page navigation inside valid bounds whenever pages regenerate
  useEffect(() => {
    const maxSpread = Math.max(0, Math.floor((book.totalPages - 1) / 2));
    if (spreadIndex > maxSpread) setSpreadIndex(maxSpread);
    if (singlePageIndex >= book.totalPages) {
      setSinglePageIndex(Math.max(0, book.totalPages - 1));
    }
  }, [book.totalPages, spreadIndex, singlePageIndex]);

  if (!schematic || !stats) return null;

  const baseName = schematic.fileName.replace(/\.(schem|nbt|schematic)$/i, '');
  const activeSortLabel =
    SORT_OPTIONS.find((o) => o.value === materialFilters.sortMode)?.label ??
    'Quantity: Largest First';

  const totalSpreads = Math.max(1, Math.ceil(book.totalPages / 2));
  const leftPage: BookPage | undefined = book.pages[spreadIndex * 2];
  const rightPage: BookPage | undefined = book.pages[spreadIndex * 2 + 1];
  const currentSinglePage: BookPage | undefined = book.pages[singlePageIndex];

  const markCopied = (key: string) => {
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const copyText = async (text: string, key: string, toastTitle: string, desc?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      markCopied(key);
      pushToast({ kind: 'success', title: toastTitle, description: desc });
    } catch {
      // Fallback textarea copy
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        markCopied(key);
        pushToast({ kind: 'success', title: toastTitle, description: desc });
      } catch {
        pushToast({
          kind: 'error',
          title: 'Clipboard blocked',
          description: 'Please download as TXT or select the page text manually.',
        });
      }
    }
  };

  const handleCopyPage = (page: BookPage) => {
    setSinglePageIndex(page.pageNumber - 1);
    // Copies ONLY page.text — exact match to preview, zero extra labels
    copyText(
      page.text,
      `page-${page.pageNumber}`,
      `Copied Page ${page.pageNumber}`,
      `${page.entryCount} materials · ${page.charCount} / ${book.effectiveCharLimit} chars`
    );
  };

  const handleCopyAll = () => {
    copyText(
      book.allPagesText,
      'all',
      `Copied all ${book.totalPages} book pages`,
      `${book.totalEntries} unique materials · ${book.totalQuantity.toLocaleString()} total items`
    );
  };

  const handleDownloadTxt = () => {
    downloadTextFile(
      book.allPagesText,
      `${baseName}_minecraft_book.txt`,
      'text/plain;charset=utf-8',
      'txt'
    );
  };

  const updateOpt = <K extends keyof BookExportOptions>(
    key: K,
    value: BookExportOptions[K]
  ) => {
    setOptions((prev) => ({ ...prev, [key]: value }));
  };

  const applyPresetLimit = (limit: number) => {
    setCustomLimitMode(false);
    setCustomLimitInput(String(limit));
    updateOpt('charLimit', limit);
  };

  const applyCustomLimit = (raw: string) => {
    setCustomLimitInput(raw);
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      updateOpt('charLimit', parsed);
    }
  };

  const renderParchmentPage = (page: BookPage, side: 'left' | 'right') => {
    const isCopied = copiedKey === `page-${page.pageNumber}`;
    const isSelected = singlePageIndex === page.pageNumber - 1;
    const pct = Math.min(100, Math.round((page.charCount / book.effectiveCharLimit) * 100));

    return (
      <div
        onClick={() => setSinglePageIndex(page.pageNumber - 1)}
        className={`relative flex min-h-[360px] flex-col justify-between p-5 transition ${
          side === 'left'
            ? 'bg-gradient-to-br from-[#f6ebd3] via-[#f2e4c4] to-[#e9d6ae] md:border-r md:border-[#b99b6b]/70 md:shadow-[inset_-14px_0_24px_-18px_rgba(62,40,18,0.45)]'
            : 'bg-gradient-to-bl from-[#f6ebd3] via-[#f2e4c4] to-[#e9d6ae] md:shadow-[inset_14px_0_24px_-18px_rgba(62,40,18,0.45)]'
        } ${isSelected ? 'ring-2 ring-inset ring-emerald-600/60' : ''}`}
      >
        {/* Top Page Number Pill inside book chrome (NOT part of copied text) */}
        <div className="mb-2 flex items-center justify-between border-b border-[#b99b6b]/45 pb-1.5 text-[10px] font-medium text-[#6e5233]">
          <span>
            Page {page.pageNumber} of {book.totalPages}
          </span>
          <span
            className={`font-mono font-semibold ${
              page.exceedsLimit ? 'text-rose-700' : 'text-[#5a4126]'
            }`}
          >
            {page.charCount} / {book.effectiveCharLimit} chars
          </span>
        </div>

        {/* Exact Book Content Preview (matches clipboard verbatim) */}
        <pre className="flex-1 overflow-x-auto whitespace-pre-wrap break-words font-mono text-[13px] leading-[1.35] text-[#281b0f]">
          {page.text}
        </pre>

        {/* Footer Info & Individual Copy Button */}
        <div className="mt-3 space-y-2 border-t border-[#b99b6b]/45 pt-2.5">
          <div className="h-1 w-full overflow-hidden rounded-full bg-[#cbb082]/50">
            <div
              className={`h-full transition-all ${
                page.exceedsLimit
                  ? 'bg-rose-600'
                  : pct > 88
                    ? 'bg-amber-600'
                    : 'bg-emerald-700'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#5a4126]">
              <b>{page.entryCount}</b> material{page.entryCount === 1 ? '' : 's'} ·{' '}
              <b>{page.totalQuantity.toLocaleString()}</b> items
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleCopyPage(page);
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold shadow-sm transition ${
                isCopied
                  ? 'bg-emerald-700 text-white'
                  : 'bg-[#4f3422] text-[#f7ecd6] hover:bg-[#3a2517]'
              }`}
            >
              {isCopied ? (
                <>
                  <Check className="h-3 w-3" /> Copied Page {page.pageNumber}
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy Page {page.pageNumber}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Compact Header & Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-medium text-amber-200">
            <BookOpen className="h-3.5 w-3.5" />
            {book.totalPages} page{book.totalPages === 1 ? '' : 's'} generated
          </span>
          <span className="font-mono text-slate-400">
            {book.totalEntries} materials · {book.totalQuantity.toLocaleString()} items
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {currentSinglePage && (
            <button
              type="button"
              onClick={() => handleCopyPage(currentSinglePage)}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
            >
              {copiedKey === `page-${currentSinglePage.pageNumber}` ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy Current (P.{currentSinglePage.pageNumber})
            </button>
          )}
          <button
            type="button"
            disabled={book.totalPages === 0}
            onClick={handleCopyAll}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-500/40 hover:text-cyan-200 disabled:opacity-40"
          >
            {copiedKey === 'all' ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            Copy All Pages
          </button>
          <button
            type="button"
            disabled={book.totalPages === 0}
            onClick={handleDownloadTxt}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5 text-amber-400" /> Download TXT
          </button>
        </div>
      </div>

      {/* Formatting, Sorting & Page Limit Controls */}
      <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
        <div className="grid gap-3 md:grid-cols-3">
          {/* Synced Sorting Order */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              Sort Order (Synced with Material Analyzer)
            </label>
            <select
              value={materialFilters.sortMode}
              onChange={(e) =>
                updateMaterialFilters({ sortMode: e.target.value as SortMode })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-500/60"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          {/* Spacing Style */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              Line Spacing
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-700 bg-slate-900 p-0.5">
              {(['compact', 'normal', 'extra'] as BookSpacing[]).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => updateOpt('spacing', sp)}
                  className={`rounded-md py-1 text-[11px] font-medium capitalize transition ${
                    options.spacing === sp
                      ? 'bg-amber-500/25 text-amber-200'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {sp}
                </button>
              ))}
            </div>
          </div>

          {/* Safe Character Limit */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              Page Character Limit (Safe default: 300)
            </label>
            <div className="flex items-center gap-1">
              {LIMIT_PRESETS.map((lim) => (
                <button
                  key={lim}
                  type="button"
                  onClick={() => applyPresetLimit(lim)}
                  className={`rounded-lg border px-2 py-1.5 font-mono text-[11px] font-medium transition ${
                    !customLimitMode && options.charLimit === lim
                      ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {lim}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCustomLimitMode(true)}
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                  customLimitMode
                    ? 'border-cyan-500/50 bg-cyan-500/20 text-cyan-200'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                Custom
              </button>
              {customLimitMode && (
                <input
                  type="number"
                  min={40}
                  max={1024}
                  value={customLimitInput}
                  onChange={(e) => applyCustomLimit(e.target.value)}
                  className="w-16 rounded-lg border border-cyan-500/50 bg-slate-900 px-2 py-1.5 font-mono text-[11px] text-white outline-none"
                />
              )}
            </div>
          </div>
        </div>

        {/* Toggle Pills */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-800/80 pt-2.5 text-xs text-slate-300">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={options.showNamespace}
              onChange={(e) => updateOpt('showNamespace', e.target.checked)}
              className="accent-emerald-500"
            />
            Show <span className="font-mono text-[11px]">minecraft:</span>
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={options.showPageTitle}
              onChange={(e) => updateOpt('showPageTitle', e.target.checked)}
              className="accent-emerald-500"
            />
            Page Titles
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={options.showPageNumber}
              onChange={(e) => updateOpt('showPageNumber', e.target.checked)}
              className="accent-emerald-500"
            />
            Page Numbers
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={options.uppercaseNames}
              onChange={(e) => updateOpt('uppercaseNames', e.target.checked)}
              className="accent-emerald-500"
            />
            UPPERCASE Names
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={options.excludeAir}
              onChange={(e) => updateOpt('excludeAir', e.target.checked)}
              className="accent-emerald-500"
            />
            Exclude Air
          </label>

          <div className="ml-auto flex items-center gap-1.5">
            <span className="text-[11px] text-slate-400">Symbol:</span>
            {(['×', 'x'] as const).map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => updateOpt('multiplierSymbol', sym)}
                className={`rounded-md border px-2 py-0.5 font-mono text-xs font-bold transition ${
                  options.multiplierSymbol === sym
                    ? 'border-amber-500/50 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                {sym}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Warnings (Oversized Entry or Limit Warnings) */}
      {book.warnings.length > 0 && (
        <div className="space-y-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
          <div className="flex items-center gap-1.5 font-semibold text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            Book Pagination Warnings
          </div>
          {book.warnings.map((w, i) => (
            <p key={i}>• {w}</p>
          ))}
        </div>
      )}

      {/* Empty State */}
      {book.totalPages === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 py-10 text-center text-xs text-slate-500">
          <FileText className="mx-auto mb-2 h-8 w-8 text-slate-700" />
          No materials available to format into book pages.
        </div>
      ) : (
        <>
          {/* Realistic Minecraft Book & Quill Two-Page Spread Preview */}
          <div className="overflow-hidden rounded-2xl border-[6px] border-[#5b3b24] bg-[#462c1a] shadow-2xl shadow-black/60">
            <div
              className={`grid ${
                rightPage ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {leftPage && renderParchmentPage(leftPage, 'left')}
              {rightPage && renderParchmentPage(rightPage, 'right')}
            </div>

            {/* Book Navigation Footer Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#3b2313] bg-[#3f2717] px-4 py-2.5 text-xs text-[#ecd9b4]">
              <button
                type="button"
                disabled={spreadIndex === 0}
                onClick={() => {
                  const next = Math.max(0, spreadIndex - 1);
                  setSpreadIndex(next);
                  setSinglePageIndex(next * 2);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#735036] bg-[#553620] px-2.5 py-1 font-semibold transition hover:bg-[#6b4429] disabled:opacity-35"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Previous
              </button>

              <div className="flex flex-wrap items-center justify-center gap-1">
                {book.pages.map((p) => {
                  const inSpread =
                    p.pageNumber === spreadIndex * 2 + 1 ||
                    p.pageNumber === spreadIndex * 2 + 2;
                  return (
                    <button
                      key={p.pageNumber}
                      type="button"
                      onClick={() => {
                        setSpreadIndex(Math.floor((p.pageNumber - 1) / 2));
                        setSinglePageIndex(p.pageNumber - 1);
                      }}
                      className={`h-6 min-w-6 rounded px-1.5 font-mono text-[11px] font-bold transition ${
                        inSpread
                          ? 'bg-[#e9d5ab] text-[#3a2312]'
                          : 'bg-[#5a3b25] text-[#dec8a0] hover:bg-[#704b30]'
                      }`}
                    >
                      {p.pageNumber}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={spreadIndex >= totalSpreads - 1}
                onClick={() => {
                  const next = Math.min(totalSpreads - 1, spreadIndex + 1);
                  setSpreadIndex(next);
                  setSinglePageIndex(next * 2);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#735036] bg-[#553620] px-2.5 py-1 font-semibold transition hover:bg-[#6b4429] disabled:opacity-35"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* All Pages Quick-Copy List (for rapid page-by-page pasting into Minecraft) */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold uppercase tracking-wider text-slate-400">
                All Generated Pages ({book.totalPages}) — Sorted by {activeSortLabel}
              </span>
              <span className="text-slate-500">
                Each Copy button copies ONLY that page's text
              </span>
            </div>
            <div className="grid max-h-56 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {book.pages.map((p) => {
                const isCopied = copiedKey === `page-${p.pageNumber}`;
                return (
                  <div
                    key={p.pageNumber}
                    onClick={() => {
                      setSpreadIndex(Math.floor((p.pageNumber - 1) / 2));
                      setSinglePageIndex(p.pageNumber - 1);
                    }}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 transition ${
                      singlePageIndex === p.pageNumber - 1
                        ? 'border-amber-500/50 bg-amber-500/10'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white">PAGE {p.pageNumber}</p>
                      <p className="truncate font-mono text-[10px] text-slate-400">
                        {p.entryCount} mat · {p.totalQuantity.toLocaleString()} items ·{' '}
                        <span
                          className={
                            p.exceedsLimit ? 'text-rose-400 font-bold' : 'text-emerald-300'
                          }
                        >
                          {p.charCount}/{book.effectiveCharLimit}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyPage(p);
                      }}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                        isCopied
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-700 bg-slate-800 text-slate-200 hover:border-amber-500/50 hover:text-amber-200'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3 w-3" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
