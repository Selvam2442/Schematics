import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Plus,
  Redo2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { SearchableBlockSelect } from './SearchableBlockSelect';
import { useBlockSelectOptions } from './QuickBulkReplacerPanel';
import { getBlockMeta } from '../core/blockCatalog';
import { analyzeReplacementRules } from '../core/replacementEngine';
import type { ReplacementRule } from '../core/types';
import { useSchematicStore } from '../store/schematicStore';

export function MultiRuleReplacerPanel() {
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

  const { sourceOptions, targetOptions } = useBlockSelectOptions();

  const [rules, setRules] = useState<ReplacementRule[]>([
    {
      id: `mrule-${crypto.randomUUID()}`,
      sourceBlockId: '',
      targetBlockId: 'minecraft:white_wool',
      preserveStates: settings.preserveStatesByDefault,
    },
  ]);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const preview = useMemo(() => {
    if (!schematic) return null;
    return analyzeReplacementRules(
      rules,
      stats,
      currentPalette,
      schematic.metadata.format
    );
  }, [schematic, rules, stats, currentPalette]);

  if (!schematic || !stats || !preview) return null;

  const addRule = () => {
    setRules((prev) => [
      ...prev,
      {
        id: `mrule-${crypto.randomUUID()}`,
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

  const loadExampleRules = () => {
    const candidates: Array<{ from: string; to: string }> = [
      { from: 'minecraft:obsidian', to: 'minecraft:black_wool' },
      { from: 'minecraft:snow_block', to: 'minecraft:white_wool' },
      { from: 'minecraft:cobblestone', to: 'minecraft:stone' },
      { from: 'minecraft:glass', to: 'minecraft:white_stained_glass' },
    ];
    const present = candidates.filter((c) =>
      sourceOptions.some((o) => o.blockId === c.from)
    );
    if (present.length === 0) return;
    setRules(
      present.map((c) => ({
        id: `mrule-${crypto.randomUUID()}`,
        sourceBlockId: c.from,
        targetBlockId: c.to,
        preserveStates: settings.preserveStatesByDefault,
      }))
    );
  };

  const executeApplyAll = () => {
    const res = applyReplacements(
      rules
        .filter((r) => r.sourceBlockId && r.targetBlockId)
        .map(({ sourceBlockId, targetBlockId, preserveStates }) => ({
          sourceBlockId,
          targetBlockId,
          preserveStates,
        }))
    );
    if (res.totalReplaced > 0) {
      setRules([
        {
          id: `mrule-${crypto.randomUUID()}`,
          sourceBlockId: '',
          targetBlockId: 'minecraft:white_wool',
          preserveStates: settings.preserveStatesByDefault,
        },
      ]);
    }
    setConfirmOpen(false);
  };

  const handleApplyClick = () => {
    if (preview.totalAffectedBlocks === 0 || preview.hasBlockingConflict) return;
    if (settings.confirmDestructive) {
      setConfirmOpen(true);
    } else {
      executeApplyAll();
    }
  };

  const activeSources = Array.from(
    new Set(rules.map((r) => r.sourceBlockId).filter(Boolean))
  );

  const canLoadExample = [
    'minecraft:obsidian',
    'minecraft:snow_block',
    'minecraft:cobblestone',
    'minecraft:glass',
  ].some((id) => sourceOptions.some((o) => o.blockId === id));

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={addRule}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
          >
            <Plus className="h-3.5 w-3.5" /> Add Rule
          </button>
          {canLoadExample && (
            <button
              type="button"
              onClick={loadExampleRules}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-200"
            >
              Auto-fill Sample Rules
            </button>
          )}
          {activeSources.length > 0 && (
            <button
              type="button"
              onClick={() => setHighlightedBlockIds(activeSources)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 transition hover:bg-cyan-500/20"
            >
              <Sparkles className="h-3.5 w-3.5" /> Highlight Sources
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={undo}
            disabled={history.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={redoStack.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" /> Redo
          </button>
        </div>
      </div>

      {/* Snapshot Protection Notice */}
      <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-200/90">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
        <span>
          <b>Atomic Snapshot Mode:</b> All rules read from the current block snapshot
          simultaneously — replacements never cascade into each other and undo as one single
          operation.
        </span>
      </div>

      {/* Rule Rows Table */}
      <div className="space-y-2.5">
        {rules.map((rule, idx) => {
          const info = preview.perRule.get(rule.id);
          const hasErr = info?.isDuplicateSource;
          const isCascade = Boolean(info && info.cascadeTargets.length > 0);
          return (
            <div
              key={rule.id}
              className={`rounded-xl border p-3 transition ${
                hasErr
                  ? 'border-rose-500/60 bg-rose-500/10'
                  : 'border-slate-800 bg-slate-900/55'
              }`}
            >
              <div className="grid items-center gap-2.5 lg:grid-cols-12">
                <div className="flex items-center gap-2 lg:col-span-5">
                  <span className="w-6 shrink-0 font-mono text-[11px] font-bold text-slate-500">
                    #{idx + 1}
                  </span>
                  <SearchableBlockSelect
                    compact
                    value={rule.sourceBlockId}
                    onChange={(v) => updateRule(rule.id, { sourceBlockId: v })}
                    options={sourceOptions}
                    placeholder="Find block..."
                    accent="rose"
                  />
                </div>

                <div className="hidden justify-center lg:col-span-1 lg:flex">
                  <ArrowRight className="h-4 w-4 text-slate-500" />
                </div>

                <div className="lg:col-span-4">
                  <SearchableBlockSelect
                    compact
                    value={rule.targetBlockId}
                    onChange={(v) => updateRule(rule.id, { targetBlockId: v })}
                    options={targetOptions}
                    placeholder="Replace with..."
                    allowCustom
                    accent="cyan"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 lg:col-span-2 lg:justify-end">
                  <span
                    className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold ${
                      info?.isDuplicateSource
                        ? 'bg-rose-500/20 text-rose-300'
                        : info?.affectedCount
                          ? 'bg-cyan-500/15 text-cyan-300'
                          : 'bg-slate-800 text-slate-500'
                    }`}
                  >
                    {(info?.affectedCount ?? 0).toLocaleString()}
                  </span>
                  <label
                    title="Preserve compatible block states"
                    className="flex cursor-pointer items-center gap-1 text-[10px] text-slate-400"
                  >
                    <input
                      type="checkbox"
                      checked={rule.preserveStates}
                      onChange={(e) =>
                        updateRule(rule.id, { preserveStates: e.target.checked })
                      }
                      className="accent-emerald-500"
                    />
                    States
                  </label>
                  <button
                    type="button"
                    disabled={rules.length === 1}
                    onClick={() => removeRule(rule.id)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400 disabled:opacity-30"
                    title="Remove rule"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {(hasErr || isCascade || info?.isSelfReplace || info?.legacyUnsupported) && (
                <div className="mt-2 flex flex-wrap gap-1.5 pl-8 text-[11px]">
                  {hasErr && (
                    <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-rose-300">
                      Duplicate source conflict — remove one rule
                    </span>
                  )}
                  {info?.isSelfReplace && (
                    <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-amber-300">
                      Same source &amp; target (no-op)
                    </span>
                  )}
                  {isCascade && (
                    <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 text-cyan-200">
                      Cascade blocked safely by snapshot mode
                    </span>
                  )}
                  {info?.legacyUnsupported && (
                    <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-amber-300">
                      Not supported in legacy .schematic export
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Warnings & Conflicts */}
      {preview.warnings.length > 0 && (
        <div
          className={`space-y-1 rounded-xl border p-3 text-xs ${
            preview.hasBlockingConflict
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5" />
            {preview.hasBlockingConflict
              ? 'Resolve Rule Conflicts Before Applying'
              : 'Rule Preview Notes'}
          </div>
          {preview.warnings.map((w, i) => (
            <p key={i}>• {w}</p>
          ))}
        </div>
      )}

      {/* Projected Totals Strip */}
      {preview.summaryLines.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Projected Material Changes ({preview.summaryLines.length} affected types)
          </p>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {preview.summaryLines.map((line) => (
              <div
                key={line.blockId}
                className="flex items-center justify-between rounded-lg bg-slate-900/70 px-2.5 py-1.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-3 w-3 shrink-0 rounded border border-white/20"
                    style={{ backgroundColor: getBlockMeta(line.blockId).color }}
                  />
                  <span className="truncate text-slate-200">{line.name}</span>
                </div>
                <span className="shrink-0 font-mono text-[11px]">
                  <span className="text-slate-500">{line.before.toLocaleString()}</span>
                  <span className="mx-1 text-slate-600">→</span>
                  <span
                    className={
                      line.delta < 0 ? 'text-rose-400' : 'text-emerald-300'
                    }
                  >
                    {line.after.toLocaleString()}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Apply All Footer */}
      <button
        type="button"
        disabled={preview.totalAffectedBlocks === 0 || preview.hasBlockingConflict}
        onClick={handleApplyClick}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-cyan-950/40 transition hover:from-cyan-500 hover:to-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ArrowLeftRight className="h-4 w-4" />
        {preview.hasBlockingConflict
          ? 'Fix Duplicate Source Conflicts'
          : preview.totalAffectedBlocks === 0
            ? 'Configure Rules to Preview & Apply'
            : `Apply All Rules (${preview.totalAffectedBlocks.toLocaleString()} blocks)`}
      </button>

      <ConfirmModal
        open={confirmOpen}
        title="Apply All Replacement Rules?"
        description={`Execute ${
          rules.filter((r) => (preview.perRule.get(r.id)?.affectedCount ?? 0) > 0).length
        } replacement rule(s) simultaneously against the current snapshot, affecting ${preview.totalAffectedBlocks.toLocaleString()} total blocks. You can undo this entire batch in one step.`}
        details={preview.summaryLines.map(
          (l) =>
            `${l.blockId}: ${l.before.toLocaleString()} → ${l.after.toLocaleString()}`
        )}
        confirmLabel={`Apply All (${preview.totalAffectedBlocks.toLocaleString()})`}
        danger={false}
        onConfirm={executeApplyAll}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
