import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Redo2,
  Search,
  Sparkles,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { SchematicViewer3D } from '../components/SchematicViewer3D';
import { UploadZone } from '../components/UploadZone';
import { useSchematicStore } from '../store/schematicStore';

export function BlockRemoverView() {
  const schematic = useSchematicStore((s) => s.schematic);
  const stats = useSchematicStore((s) => s.stats);
  const removeBlockTypes = useSchematicStore((s) => s.removeBlockTypes);
  const highlightedBlockIds = useSchematicStore((s) => s.highlightedBlockIds);
  const setHighlightedBlockIds = useSchematicStore((s) => s.setHighlightedBlockIds);
  const toggleHighlightBlock = useSchematicStore((s) => s.toggleHighlightBlock);
  const history = useSchematicStore((s) => s.history);
  const redoStack = useSchematicStore((s) => s.redoStack);
  const undo = useSchematicStore((s) => s.undo);
  const redo = useSchematicStore((s) => s.redo);
  const settings = useSchematicStore((s) => s.settings);

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const allBlocks = useMemo(() => {
    if (!stats) return [];
    return stats.materials.filter((m) => !m.isAir);
  }, [stats]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allBlocks;
    return allBlocks.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.blockId.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
    );
  }, [allBlocks, search]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const highlightSet = useMemo(() => new Set(highlightedBlockIds), [highlightedBlockIds]);

  const totalAffected = useMemo(
    () =>
      allBlocks
        .filter((b) => selectedSet.has(b.blockId))
        .reduce((sum, b) => sum + b.quantity, 0),
    [allBlocks, selectedSet]
  );

  if (!schematic || !stats) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <h2 className="text-xl font-bold text-white">Universal Block Remover</h2>
        <p className="text-sm text-slate-400">
          Upload a schematic to detect every block type inside and remove any selection cleanly.
        </p>
        <UploadZone />
      </div>
    );
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAllFiltered = () => {
    const ids = filtered.map((b) => b.blockId);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const deselectAll = () => setSelectedIds([]);

  const executeRemoval = () => {
    removeBlockTypes(selectedIds);
    setSelectedIds([]);
    setConfirmOpen(false);
  };

  const handleRemoveClick = () => {
    if (selectedIds.length === 0) return;
    if (settings.confirmDestructive) {
      setConfirmOpen(true);
    } else {
      executeRemoval();
    }
  };

  const selectedDetails = allBlocks
    .filter((b) => selectedSet.has(b.blockId))
    .map((b) => `${b.blockId} (${b.quantity.toLocaleString()} blocks)`);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Universal Block Remover</h2>
          <p className="text-xs text-slate-400 sm:text-sm">
            Select any combination of the <b className="text-emerald-300">{allBlocks.length}</b>{' '}
            detected block types to convert to <span className="font-mono">minecraft:air</span>{' '}
            while preserving exact dimensions &amp; coordinates.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={undo}
            disabled={history.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0d121b] px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo ({history.length})
          </button>
          <button
            onClick={redo}
            disabled={redoStack.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0d121b] px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" />
            Redo ({redoStack.length})
          </button>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-12">
        {/* Left: Block Type Selector List */}
        <div className="flex flex-col rounded-2xl border border-slate-800/80 bg-[#0d121b] xl:col-span-5">
          <div className="space-y-3 border-b border-slate-800/80 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search block name or ID (e.g. obsidian, glass)..."
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 py-2 pr-3 pl-9 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-500/60"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={selectAllFiltered}
                  className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
                >
                  Select All ({filtered.length})
                </button>
                <button
                  onClick={deselectAll}
                  className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
                >
                  Deselect All
                </button>
              </div>

              {selectedIds.length > 0 && (
                <button
                  onClick={() => setHighlightedBlockIds(selectedIds)}
                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-300 transition hover:bg-cyan-500/20"
                >
                  <Sparkles className="h-3 w-3" />
                  Highlight Selected
                </button>
              )}
            </div>
          </div>

          <div className="max-h-[430px] flex-1 space-y-1 overflow-y-auto p-2.5">
            {filtered.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No blocks match "{search}".
              </div>
            ) : (
              filtered.map((b) => {
                const isSel = selectedSet.has(b.blockId);
                const isHi = highlightSet.has(b.blockId);
                return (
                  <div
                    key={b.blockId}
                    onClick={() => toggleSelect(b.blockId)}
                    className={`group flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-2.5 transition ${
                      isSel
                        ? 'border-rose-500/50 bg-rose-500/10'
                        : 'border-transparent bg-slate-900/40 hover:border-slate-700 hover:bg-slate-900'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {isSel ? (
                        <CheckSquare className="h-4 w-4 shrink-0 text-rose-400" />
                      ) : (
                        <Square className="h-4 w-4 shrink-0 text-slate-600 group-hover:text-slate-400" />
                      )}
                      <span
                        className="h-5 w-5 shrink-0 rounded border border-white/20"
                        style={{ backgroundColor: b.color }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white">{b.name}</p>
                        <p className="truncate font-mono text-[10px] text-slate-400">
                          {b.blockId}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleHighlightBlock(b.blockId);
                        }}
                        title="Highlight in 3D"
                        className={`rounded-md p-1 transition ${
                          isHi
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'text-slate-500 hover:bg-slate-800 hover:text-cyan-300'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                      </button>
                      <div className="text-right">
                        <p className="font-mono text-xs font-semibold text-emerald-300">
                          {b.quantity.toLocaleString()}
                        </p>
                        <p className="font-mono text-[10px] text-slate-500">
                          {b.percentage.toFixed(1)}%
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Sticky Removal Action Footer */}
          <div className="border-t border-slate-800/80 bg-[#0b0f17] p-4 rounded-b-2xl">
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="text-slate-400">
                Selected types: <b className="text-white">{selectedIds.length}</b>
              </span>
              <span className="text-slate-400">
                Total affected:{' '}
                <b className="font-mono text-rose-400">{totalAffected.toLocaleString()}</b>{' '}
                blocks
              </span>
            </div>
            <button
              disabled={selectedIds.length === 0}
              onClick={handleRemoveClick}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" />
              {selectedIds.length === 0
                ? 'Select Block Types to Remove'
                : `Remove ${totalAffected.toLocaleString()} Selected Block${totalAffected === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>

        {/* Right: Live 3D Preview */}
        <div className="xl:col-span-7">
          <SchematicViewer3D heightClass="h-[590px]" />
        </div>
      </div>

      <ConfirmModal
        open={confirmOpen}
        title="Confirm Block Removal"
        description={`You are about to remove exactly ${totalAffected.toLocaleString()} block${
          totalAffected === 1 ? '' : 's'
        } across ${selectedIds.length} block type${
          selectedIds.length === 1 ? '' : 's'
        }. Removed blocks will become minecraft:air. All other blocks and schematic dimensions remain unchanged.`}
        details={selectedDetails}
        confirmLabel={`Remove ${totalAffected.toLocaleString()} Blocks`}
        onConfirm={executeRemoval}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
