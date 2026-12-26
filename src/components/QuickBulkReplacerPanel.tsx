import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Redo2,
  Sparkles,
  Undo2,
  Zap,
} from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { SearchableBlockSelect, type BlockOption } from './SearchableBlockSelect';
import { COMMON_BLOCK_IDS, getBlockMeta } from '../core/blockCatalog';
import { formatBlockDisplayName, normalizeBlockId } from '../core/blockStates';
import { analyzeReplacementRules } from '../core/replacementEngine';
import { useSchematicStore } from '../store/schematicStore';

const QUICK_PRESETS: Array<{ from: string; to: string; label: string }> = [
  { from: 'minecraft:obsidian', to: 'minecraft:black_wool', label: 'Obsidian → Black Wool' },
  { from: 'minecraft:snow_block', to: 'minecraft:white_wool', label: 'Snow → White Wool' },
  { from: 'minecraft:cobblestone', to: 'minecraft:stone', label: 'Cobble → Stone' },
  { from: 'minecraft:glass', to: 'minecraft:white_stained_glass', label: 'Glass → White Glass' },
  { from: 'minecraft:oak_planks', to: 'minecraft:spruce_planks', label: 'Oak → Spruce Planks' },
  { from: 'minecraft:stone_bricks', to: 'minecraft:deepslate_bricks', label: 'Stone Bricks → Deepslate' },
];

export function useBlockSelectOptions() {
  const stats = useSchematicStore((s) => s.stats);

  const sourceOptions = useMemo<BlockOption[]>(() => {
    if (!stats) return [];
    return stats.materials
      .filter((m) => !m.isAir)
      .map((m) => ({
        blockId: m.blockId,
        name: m.name,
        color: m.color,
        category: m.category,
        quantity: m.quantity,
      }));
  }, [stats]);

  const targetOptions = useMemo<BlockOption[]>(() => {
    const qtyMap = new Map<string, number>();
    if (stats) {
      stats.materials.forEach((m) => qtyMap.set(m.blockId, m.quantity));
    }
    const idSet = new Set<string>(COMMON_BLOCK_IDS);
    sourceOptions.forEach((o) => idSet.add(o.blockId));

    return Array.from(idSet)
      .map((id) => {
        const meta = getBlockMeta(id);
        return {
          blockId: id,
          name: meta.name,
          color: meta.color,
          category: meta.category,
          quantity: qtyMap.get(id),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [stats, sourceOptions]);

  return { sourceOptions, targetOptions };
}

export function QuickBulkReplacerPanel() {
  const schematic = useSchematicStore((s) => s.schematic);
  const stats = useSchematicStore((s) => s.stats);
  const currentPalette = useSchematicStore((s) => s.currentPalette);
  const applyReplacements = useSchematicStore((s) => s.applyReplacements);
  const setHighlightedBlockIds = useSchematicStore((s) => s.setHighlightedBlockIds);
  const quickReplaceSource = useSchematicStore((s) => s.quickReplaceSource);
  const setQuickReplaceSource = useSchematicStore((s) => s.setQuickReplaceSource);
  const history = useSchematicStore((s) => s.history);
  const redoStack = useSchematicStore((s) => s.redoStack);
  const undo = useSchematicStore((s) => s.undo);
  const redo = useSchematicStore((s) => s.redo);
  const settings = useSchematicStore((s) => s.settings);

  const { sourceOptions, targetOptions } = useBlockSelectOptions();

  const [sourceId, setSourceId] = useState(quickReplaceSource || '');
  const [targetId, setTargetId] = useState('minecraft:black_wool');
  const [preserveStates, setPreserveStates] = useState(settings.preserveStatesByDefault);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Sync external prefill (e.g. clicking "Replace" in 3D viewer)
  useEffect(() => {
    if (quickReplaceSource) {
      setSourceId(quickReplaceSource);
    }
  }, [quickReplaceSource]);

  // If the selected source disappears (e.g. replaced to 0), clear cleanly
  useEffect(() => {
    if (sourceId && !sourceOptions.some((o) => o.blockId === sourceId)) {
      setSourceId('');
    }
  }, [sourceId, sourceOptions]);

  const preview = useMemo(() => {
    if (!schematic) return null;
    return analyzeReplacementRules(
      [{ id: 'quick', sourceBlockId: sourceId, targetBlockId: targetId, preserveStates }],
      stats,
      currentPalette,
      schematic.metadata.format
    );
  }, [schematic, stats, currentPalette, sourceId, targetId, preserveStates]);

  if (!schematic || !stats) return null;

  const affected = preview?.totalAffectedBlocks ?? 0;
  const availablePresets = QUICK_PRESETS.filter((p) =>
    sourceOptions.some((o) => o.blockId === p.from)
  );
  const sameBlock =
    Boolean(sourceId && targetId) &&
    normalizeBlockId(sourceId) === normalizeBlockId(targetId);

  const executeReplace = () => {
    if (affected === 0 || sameBlock) return;
    const res = applyReplacements([
      { sourceBlockId: sourceId, targetBlockId: targetId, preserveStates },
    ]);
    if (res.totalReplaced > 0) {
      setSourceId('');
      setQuickReplaceSource('');
    }
    setConfirmOpen(false);
  };

  const handleReplaceClick = () => {
    if (affected === 0 || sameBlock) return;
    if (settings.confirmDestructive) {
      setConfirmOpen(true);
    } else {
      executeReplace();
    }
  };

  const confirmDetails =
    preview?.summaryLines.map(
      (line) =>
        `${line.blockId}: ${line.before.toLocaleString()} → ${line.after.toLocaleString()} (${
          line.delta >= 0 ? `+${line.delta.toLocaleString()}` : line.delta.toLocaleString()
        })`
    ) ?? [];

  return (
    <div className="space-y-4">
      {/* One-Click Presets */}
      {availablePresets.length > 0 && (
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Zap className="h-3.5 w-3.5 text-amber-400" />
            Quick Select (Blocks Found in This Schematic)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {availablePresets.map((preset) => {
              const qty =
                sourceOptions.find((o) => o.blockId === preset.from)?.quantity ?? 0;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setSourceId(preset.from);
                    setTargetId(preset.to);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/70 px-2.5 py-1.5 text-xs text-slate-200 transition hover:border-cyan-500/50 hover:bg-cyan-500/10 hover:text-cyan-200"
                >
                  <span>{preset.label}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                    {qty.toLocaleString()}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* One-Click Bulk Selector Grid */}
      <div className="grid items-end gap-3 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <label className="mb-1.5 block text-xs font-semibold text-slate-300">
            Find Block (Source)
          </label>
          <SearchableBlockSelect
            value={sourceId}
            onChange={setSourceId}
            options={sourceOptions}
            placeholder="Search block in schematic..."
            accent="rose"
          />
        </div>

        <div className="hidden justify-center pb-3 lg:col-span-1 lg:flex">
          <div className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-cyan-400">
            <ArrowRight className="h-4 w-4" />
          </div>
        </div>

        <div className="lg:col-span-5">
          <label className="mb-1.5 block text-xs font-semibold text-slate-300">
            Replace With (Target — searchable or custom ID)
          </label>
          <SearchableBlockSelect
            value={targetId}
            onChange={setTargetId}
            options={targetOptions}
            placeholder="Search replacement block..."
            allowCustom
            accent="cyan"
          />
        </div>

        <div className="lg:col-span-1 flex lg:justify-end">
          <button
            type="button"
            disabled={!sourceId}
            onClick={() => sourceId && setHighlightedBlockIds([sourceId])}
            title="Highlight source block in 3D"
            className="flex h-[44px] w-full items-center justify-center gap-1 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/20 disabled:opacity-35 lg:w-[44px] lg:px-0"
          >
            <Sparkles className="h-4 w-4" />
            <span className="lg:hidden">Highlight in 3D</span>
          </button>
        </div>
      </div>

      {/* Options & Live Delta Preview */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5">
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={preserveStates}
            onChange={(e) => setPreserveStates(e.target.checked)}
            className="accent-emerald-500"
          />
          Preserve compatible block states (facing, half, axis, waterlogged)
        </label>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={undo}
            disabled={history.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={redoStack.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" /> Redo
          </button>
        </div>
      </div>

      {/* Before → After Projected Counts */}
      {preview && preview.summaryLines.length > 0 && !sameBlock && (
        <div className="grid gap-2 sm:grid-cols-2">
          {preview.summaryLines.map((line) => (
            <div
              key={line.blockId}
              className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-4 w-4 shrink-0 rounded border border-white/20"
                  style={{ backgroundColor: getBlockMeta(line.blockId).color }}
                />
                <span className="truncate font-semibold text-white">{line.name}</span>
              </div>
              <div className="shrink-0 font-mono">
                <span className="text-slate-400">{line.before.toLocaleString()}</span>
                <span className="mx-1.5 text-slate-600">→</span>
                <span
                  className={
                    line.delta < 0
                      ? 'font-bold text-rose-400'
                      : 'font-bold text-emerald-300'
                  }
                >
                  {line.after.toLocaleString()}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {sameBlock && (
        <p className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          Source and replacement blocks are identical — choose a different replacement block.
        </p>
      )}

      {preview && preview.warnings.length > 0 && (
        <div className="space-y-1 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
          <div className="flex items-center gap-1.5 font-semibold text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" /> Compatibility Notes
          </div>
          {preview.warnings.map((w, i) => (
            <p key={i}>• {w}</p>
          ))}
        </div>
      )}

      {/* Primary Replace All Button */}
      <button
        type="button"
        disabled={affected === 0 || sameBlock}
        onClick={handleReplaceClick}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-950/50 transition hover:from-emerald-500 hover:to-cyan-500 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ArrowLeftRight className="h-4 w-4" />
        {affected === 0
          ? 'Select Source & Replacement Blocks'
          : `Replace All ${affected.toLocaleString()} ${formatBlockDisplayName(
              sourceId
            )} → ${formatBlockDisplayName(targetId)}`}
      </button>

      <ConfirmModal
        open={confirmOpen}
        title="Confirm Bulk Block Replacement"
        description={`Replace ALL ${affected.toLocaleString()} occurrence${
          affected === 1 ? '' : 's'
        } of ${formatBlockDisplayName(sourceId)} with ${formatBlockDisplayName(
          targetId
        )}? All other blocks and schematic dimensions remain completely unchanged.`}
        details={[
          ...confirmDetails,
          ...(preview?.warnings ?? []).map((w) => `Note: ${w}`),
        ]}
        confirmLabel={`Replace All (${affected.toLocaleString()})`}
        danger={false}
        onConfirm={executeReplace}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
