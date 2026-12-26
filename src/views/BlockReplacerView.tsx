import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Plus,
  Redo2,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { SchematicViewer3D } from '../components/SchematicViewer3D';
import { UploadZone } from '../components/UploadZone';
import { COMMON_BLOCK_IDS, getBlockMeta } from '../core/blockCatalog';
import {
  normalizeBlockId,
  transferBlockStateProperties,
} from '../core/blockStates';
import { hasLegacyMapping } from '../core/legacyBlockMap';
import type { ReplacementRule } from '../core/types';
import { useSchematicStore } from '../store/schematicStore';

export function BlockReplacerView() {
  const schematic = useSchematicStore((s) => s.schematic);
  const stats = useSchematicStore((s) => s.stats);
  const currentPalette = useSchematicStore((s) => s.currentPalette);
  const applyReplacements = useSchematicStore((s) => s.applyReplacements);
  const setHighlightedBlockIds = useSchematicStore((s) => s.setHighlightedBlockIds);
  const history = useSchematicStore((s) => s.history);
  const redoStack = useSchematicStore((s) => s.redoStack);
  const undo = useSchematicStore((s) => s.undo);
  const redo = useSchematicStore((s) => s.redo);
  const settings = useSchematicStore((s) => s.settings);

  const [rules, setRules] = useState<ReplacementRule[]>([
    {
      id: 'rule-1',
      sourceBlockId: '',
      targetBlockId: 'minecraft:white_wool',
      preserveStates: settings.preserveStatesByDefault,
    },
  ]);
  const [targetFilter, setTargetFilter] = useState('');

  const availableBlocks = useMemo(
    () => (stats ? stats.materials.filter((m) => !m.isAir) : []),
    [stats]
  );

  // Merge common target blocks + schematic blocks + custom typed ID
  const targetOptions = useMemo(() => {
    const set = new Set<string>(COMMON_BLOCK_IDS);
    availableBlocks.forEach((b) => set.add(b.blockId));
    const q = targetFilter.trim().toLowerCase();
    const list = Array.from(set).sort();
    if (!q) return list;
    return list.filter(
      (id) =>
        id.includes(q) || getBlockMeta(id).name.toLowerCase().includes(q)
    );
  }, [availableBlocks, targetFilter]);

  // Live preview of impact counts & state compatibility warnings before applying!
  const preview = useMemo(() => {
    if (!stats || !schematic) {
      return { totalAffected: 0, perRule: new Map<string, number>(), warnings: [] as string[] };
    }
    const perRule = new Map<string, number>();
    const warnings: string[] = [];
    let totalAffected = 0;

    for (const r of rules) {
      if (!r.sourceBlockId || !r.targetBlockId) {
        perRule.set(r.id, 0);
        continue;
      }
      const src = normalizeBlockId(r.sourceBlockId);
      const dst = normalizeBlockId(r.targetBlockId);
      if (src === dst) {
        perRule.set(r.id, 0);
        continue;
      }

      const mat = stats.materials.find((m) => m.blockId === src);
      const count = mat?.quantity ?? 0;
      perRule.set(r.id, count);
      totalAffected += count;

      if (count > 0) {
        // Check legacy compatibility
        if (schematic.metadata.format === 'schematic' && !hasLegacyMapping(dst)) {
          warnings.push(
            `Legacy .schematic format: "${dst}" has no numeric ID mapping. Export will fail unless you choose a legacy-supported block.`
          );
        }

        // Check dropped block states
        const droppedSet = new Set<string>();
        for (const p of currentPalette) {
          if (p.blockId !== src) continue;
          const { droppedKeys } = transferBlockStateProperties(
            p.properties,
            dst,
            r.preserveStates
          );
          droppedKeys.forEach((k) => droppedSet.add(k));
        }
        if (droppedSet.size > 0) {
          warnings.push(
            `${getBlockMeta(src).name} → ${getBlockMeta(dst).name}: incompatible state propert${
              droppedSet.size > 1 ? 'ies' : 'y'
            } [${Array.from(droppedSet).join(', ')}] will fall back to default.`
          );
        }
      }
    }

    return { totalAffected, perRule, warnings };
  }, [rules, stats, schematic, currentPalette]);

  if (!schematic || !stats) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <h2 className="text-xl font-bold text-white">Block Replacement Studio</h2>
        <p className="text-sm text-slate-400">
          Upload a schematic to replace any block type with another while preserving compatible block states.
        </p>
        <UploadZone />
      </div>
    );
  }

  const addRule = () => {
    setRules((prev) => [
      ...prev,
      {
        id: `rule-${crypto.randomUUID()}`,
        sourceBlockId: '',
        targetBlockId: 'minecraft:stone',
        preserveStates: settings.preserveStatesByDefault,
      },
    ]);
  };

  const updateRule = (id: string, patch: Partial<ReplacementRule>) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRule = (id: string) => {
    setRules((prev) => (prev.length === 1 ? prev : prev.filter((r) => r.id !== id)));
  };

  const handleApply = () => {
    const valid = rules.filter(
      (r) =>
        r.sourceBlockId &&
        r.targetBlockId &&
        normalizeBlockId(r.sourceBlockId) !== normalizeBlockId(r.targetBlockId)
    );
    if (valid.length === 0) return;
    const res = applyReplacements(valid.map(({ sourceBlockId, targetBlockId, preserveStates }) => ({
      sourceBlockId,
      targetBlockId,
      preserveStates,
    })));
    if (res.totalReplaced > 0) {
      // Clear source fields so accidental double-apply doesn't happen
      setRules([
        {
          id: `rule-${crypto.randomUUID()}`,
          sourceBlockId: '',
          targetBlockId: 'minecraft:white_wool',
          preserveStates: settings.preserveStatesByDefault,
        },
      ]);
    }
  };

  const activeSources = rules.map((r) => r.sourceBlockId).filter(Boolean);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Block Replacement Studio</h2>
          <p className="text-xs text-slate-400 sm:text-sm">
            Swap one or multiple block types simultaneously. Valid block states (facing, half, axis,
            waterlogged) are transferred automatically where compatible.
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
        {/* Left: Rule Builder */}
        <div className="flex flex-col rounded-2xl border border-slate-800/80 bg-[#0d121b] xl:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-800/80 p-4">
            <h3 className="text-sm font-semibold text-white">Replacement Queue</h3>
            <button
              onClick={addRule}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Rule
            </button>
          </div>

          {/* Quick filter for target list */}
          <div className="border-b border-slate-800/60 px-4 py-2.5">
            <input
              type="text"
              value={targetFilter}
              onChange={(e) => setTargetFilter(e.target.value)}
              placeholder="Filter target block dropdown (e.g. wool, oak, stone)..."
              className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500/60"
            />
          </div>

          <div className="max-h-[380px] flex-1 space-y-3 overflow-y-auto p-4">
            {rules.map((rule, idx) => {
              const affected = preview.perRule.get(rule.id) ?? 0;
              const srcMeta = rule.sourceBlockId ? getBlockMeta(rule.sourceBlockId) : null;
              const dstMeta = rule.targetBlockId ? getBlockMeta(rule.targetBlockId) : null;

              return (
                <div
                  key={rule.id}
                  className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold text-slate-400">
                      RULE #{idx + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-cyan-300">
                        {affected.toLocaleString()} blocks
                      </span>
                      {rules.length > 1 && (
                        <button
                          onClick={() => removeRule(rule.id)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Source Block */}
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-400">
                      Replace Source Block
                    </label>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-7 w-7 shrink-0 rounded-lg border border-white/15"
                        style={{ backgroundColor: srcMeta?.color ?? '#1e293b' }}
                      />
                      <select
                        value={rule.sourceBlockId}
                        onChange={(e) => updateRule(rule.id, { sourceBlockId: e.target.value })}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-500/60"
                      >
                        <option value="">-- Choose source block --</option>
                        {availableBlocks.map((b) => (
                          <option key={b.blockId} value={b.blockId}>
                            {b.name} ({b.quantity.toLocaleString()}) — {b.blockId}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-center">
                    <ArrowRight className="h-4 w-4 rotate-90 text-slate-600" />
                  </div>

                  {/* Target Block */}
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-400">
                      With Replacement Block (select or type custom ID)
                    </label>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-7 w-7 shrink-0 rounded-lg border border-white/15"
                        style={{ backgroundColor: dstMeta?.color ?? '#1e293b' }}
                      />
                      <input
                        list={`targets-${rule.id}`}
                        value={rule.targetBlockId}
                        onChange={(e) => updateRule(rule.id, { targetBlockId: e.target.value })}
                        placeholder="minecraft:white_wool"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-cyan-200 outline-none focus:border-cyan-500/60"
                      />
                      <datalist id={`targets-${rule.id}`}>
                        {targetOptions.map((id) => (
                          <option key={id} value={id}>
                            {getBlockMeta(id).name}
                          </option>
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={rule.preserveStates}
                      onChange={(e) =>
                        updateRule(rule.id, { preserveStates: e.target.checked })
                      }
                      className="rounded border-slate-600 accent-emerald-500"
                    />
                    Preserve compatible block states (facing, half, axis, etc.)
                  </label>
                </div>
              );
            })}

            {preview.warnings.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
                <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Block State &amp; Compatibility Notes
                </div>
                {preview.warnings.map((w, i) => (
                  <p key={i} className="leading-relaxed">
                    • {w}
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2.5 rounded-b-2xl border-t border-slate-800/80 bg-[#0b0f17] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Preview total changes:</span>
              <span className="font-mono text-sm font-bold text-cyan-300">
                {preview.totalAffected.toLocaleString()} blocks
              </span>
            </div>

            <div className="flex gap-2">
              {activeSources.length > 0 && (
                <button
                  onClick={() => setHighlightedBlockIds(activeSources)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-2.5 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/20"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Preview in 3D
                </button>
              )}
              <button
                disabled={preview.totalAffected === 0}
                onClick={handleApply}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:from-emerald-500 hover:to-cyan-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowLeftRight className="h-4 w-4" />
                Apply Replacements
              </button>
            </div>
          </div>
        </div>

        {/* Right: Live 3D Preview */}
        <div className="xl:col-span-7">
          <SchematicViewer3D heightClass="h-[590px]" />
        </div>
      </div>
    </div>
  );
}
