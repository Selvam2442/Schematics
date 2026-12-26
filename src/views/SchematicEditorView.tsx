import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Download,
  Redo2,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { SchematicViewer3D } from '../components/SchematicViewer3D';
import { UploadZone } from '../components/UploadZone';
import { useSchematicStore } from '../store/schematicStore';

export function SchematicEditorView() {
  const schematic = useSchematicStore((s) => s.schematic);
  const stats = useSchematicStore((s) => s.stats);
  const history = useSchematicStore((s) => s.history);
  const redoStack = useSchematicStore((s) => s.redoStack);
  const undo = useSchematicStore((s) => s.undo);
  const redo = useSchematicStore((s) => s.redo);
  const resetToOriginal = useSchematicStore((s) => s.resetToOriginal);
  const exportModified = useSchematicStore((s) => s.exportModified);
  const downloadOriginal = useSchematicStore((s) => s.downloadOriginal);
  const highlightedBlockIds = useSchematicStore((s) => s.highlightedBlockIds);
  const toggleHighlightBlock = useSchematicStore((s) => s.toggleHighlightBlock);
  const removeBlockTypes = useSchematicStore((s) => s.removeBlockTypes);
  const setActiveSection = useSchematicStore((s) => s.setActiveSection);
  const settings = useSchematicStore((s) => s.settings);

  const [paletteSearch, setPaletteSearch] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const paletteList = useMemo(() => {
    if (!stats) return [];
    const q = paletteSearch.trim().toLowerCase();
    return stats.materials
      .filter((m) => !m.isAir)
      .filter(
        (m) =>
          !q ||
          m.name.toLowerCase().includes(q) ||
          m.blockId.toLowerCase().includes(q)
      );
  }, [stats, paletteSearch]);

  if (!schematic || !stats) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <h2 className="text-xl font-bold text-white">3D Schematic Editor</h2>
        <p className="text-sm text-slate-400">
          Upload a Minecraft schematic to inspect blocks in 3D, toggle layers, highlight types,
          and make lossless edits.
        </p>
        <UploadZone />
      </div>
    );
  }

  const highlightSet = new Set(highlightedBlockIds);

  return (
    <div className="space-y-4">
      {/* Compact Editor Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-[#0d121b] p-3.5">
        <div>
          <h2 className="text-base font-bold text-white">
            3D Schematic Editor —{' '}
            <span className="font-mono text-emerald-300">{schematic.fileName}</span>
          </h2>
          <p className="text-xs text-slate-400">
            {schematic.metadata.width}×{schematic.metadata.height}×{schematic.metadata.length} ·{' '}
            {stats.nonAirBlocks.toLocaleString()} active blocks · {stats.uniqueNonAirTypes} unique
            types
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={undo}
            disabled={history.length === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </button>
          <button
            onClick={redo}
            disabled={redoStack.length === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" /> Redo
          </button>
          <button
            onClick={() => {
              if (settings.confirmDestructive) setConfirmReset(true);
              else resetToOriginal();
            }}
            disabled={history.length === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
          <button
            onClick={downloadOriginal}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            Original
          </button>
          <button
            onClick={exportModified}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:from-emerald-500 hover:to-cyan-500"
          >
            <Download className="h-3.5 w-3.5" /> Export
          </button>
        </div>
      </div>

      {/* Main Canvas + Right Quick Palette */}
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="xl:col-span-9">
          <SchematicViewer3D heightClass="h-[620px]" />
        </div>

        <div className="flex h-[620px] flex-col rounded-2xl border border-slate-800/80 bg-[#0d121b] xl:col-span-3">
          <div className="border-b border-slate-800/80 p-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
              Block Palette ({paletteList.length})
            </h3>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={paletteSearch}
                onChange={(e) => setPaletteSearch(e.target.value)}
                placeholder="Filter blocks..."
                className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 py-1.5 pr-2.5 pl-8 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500/60"
              />
            </div>
          </div>

          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {paletteList.map((m) => {
              const isHi = highlightSet.has(m.blockId);
              return (
                <div
                  key={m.blockId}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition ${
                    isHi
                      ? 'border-cyan-500/50 bg-cyan-500/10'
                      : 'border-transparent bg-slate-900/40 hover:border-slate-700'
                  }`}
                >
                  <button
                    onClick={() => toggleHighlightBlock(m.blockId)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    title="Click to highlight in 3D"
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded border border-white/20"
                      style={{ backgroundColor: m.color }}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-white">{m.name}</p>
                      <p className="font-mono text-[10px] text-emerald-300">
                        {m.quantity.toLocaleString()}
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      onClick={() => toggleHighlightBlock(m.blockId)}
                      title="Highlight"
                      className={`rounded p-1 transition ${
                        isHi
                          ? 'text-cyan-300'
                          : 'text-slate-500 hover:bg-slate-800 hover:text-cyan-300'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => removeBlockTypes([m.blockId])}
                      title={`Remove all ${m.name}`}
                      className="rounded p-1 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-slate-800/80 p-3">
            <button
              onClick={() => setActiveSection('remover')}
              className="flex items-center justify-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 py-1.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3 w-3" /> Remover
            </button>
            <button
              onClick={() => setActiveSection('replacer')}
              className="flex items-center justify-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 py-1.5 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/20"
            >
              <ArrowLeftRight className="h-3 w-3" /> Replacer
            </button>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmReset}
        title="Reset Schematic to Original?"
        description="This will revert all block removals and replacements made during this session. Your original uploaded file data will be restored completely."
        confirmLabel="Reset to Original"
        onConfirm={() => {
          resetToOriginal();
          setConfirmReset(false);
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
