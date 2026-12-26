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
import { ConfirmModal } from './ConfirmModal';
import { useSchematicStore } from '../store/schematicStore';

export function BlockRemoverPanel({ maxHeightClass = 'max-h-[380px]' }: { maxHeightClass?: string }) {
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

  if (!schematic || !stats) return null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAllFiltered = () => {
    const ids = filtered.map((b) => b.blockId);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search block name or ID (e.g. obsidian, glass)..."
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 py-2 pr-3 pl-9 text-xs text-white placeholder-slate-500 outline-none focus:border-rose-500/60"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={selectAllFiltered}
            className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Select All ({filtered.length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Deselect
          </button>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setHighlightedBlockIds(selectedIds)}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20"
            >
              <Sparkles className="h-3 w-3" /> Highlight
            </button>
          )}
          <button
            type="button"
            onClick={undo}
            disabled={history.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={redoStack.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className={`${maxHeightClass} grid gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2`}>
        {filtered.length === 0 ? (
          <div className="col-span-full py-10 text-center text-xs text-slate-500">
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
                className={`group flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                  isSel
                    ? 'border-rose-500/50 bg-rose-500/10'
                    : 'border-slate-800/70 bg-slate-900/45 hover:border-slate-700'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {isSel ? (
                    <CheckSquare className="h-4 w-4 shrink-0 text-rose-400" />
                  ) : (
                    <Square className="h-4 w-4 shrink-0 text-slate-600 group-hover:text-slate-400" />
                  )}
                  <span
                    className="h-4 w-4 shrink-0 rounded border border-white/20"
                    style={{ backgroundColor: b.color }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">{b.name}</p>
                    <p className="truncate font-mono text-[10px] text-slate-400">
                      {b.blockId}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleHighlightBlock(b.blockId);
                    }}
                    className={`rounded p-1 transition ${
                      isHi
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-500 hover:bg-slate-800 hover:text-cyan-300'
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                  </button>
                  <span className="font-mono text-xs font-bold text-emerald-300">
                    {b.quantity.toLocaleString()}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3">
        <div className="text-xs text-slate-400">
          Selected: <b className="text-white">{selectedIds.length}</b> types · Affected:{' '}
          <b className="font-mono text-rose-400">{totalAffected.toLocaleString()}</b> blocks
        </div>
        <button
          type="button"
          disabled={selectedIds.length === 0}
          onClick={handleRemoveClick}
          className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {selectedIds.length === 0
            ? 'Select Blocks to Remove'
            : `Remove ${totalAffected.toLocaleString()} Blocks`}
        </button>
      </div>

      <ConfirmModal
        open={confirmOpen}
        title="Confirm Block Removal"
        description={`Remove exactly ${totalAffected.toLocaleString()} block${
          totalAffected === 1 ? '' : 's'
        } across ${selectedIds.length} block type${
          selectedIds.length === 1 ? '' : 's'
        }? Removed blocks become minecraft:air. Dimensions & unaffected blocks remain untouched.`}
        details={selectedDetails}
        confirmLabel={`Remove ${totalAffected.toLocaleString()} Blocks`}
        onConfirm={executeRemoval}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
