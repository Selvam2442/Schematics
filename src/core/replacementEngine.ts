/**
 * Pure snapshot-based bulk block replacement engine.
 * Guarantees ALL rules operate simultaneously on the pre-operation block snapshot
 * (preventing accidental cascading replacements) and detects conflicting rules.
 */
import {
  createPaletteEntry,
  formatBlockDisplayName,
  normalizeBlockId,
  transferBlockStateProperties,
} from './blockStates';
import { hasLegacyMapping } from './legacyBlockMap';
import type { PaletteEntry, ReplacementRule, SchematicFormat } from './types';
import type { MaterialStats } from './materialAnalyzer';

export interface RuleAnalysis {
  ruleId: string;
  sourceBlockId: string;
  targetBlockId: string;
  affectedCount: number;
  isSelfReplace: boolean;
  isDuplicateSource: boolean;
  isMissingSource: boolean;
  cascadeTargets: string[];
  droppedProperties: string[];
  legacyUnsupported: boolean;
}

export interface ReplacementPreview {
  perRule: Map<string, RuleAnalysis>;
  totalAffectedBlocks: number;
  conflictSources: string[];
  hasBlockingConflict: boolean;
  cascadePairs: Array<{ from: string; via: string; to: string }>;
  warnings: string[];
  summaryLines: Array<{
    blockId: string;
    name: string;
    before: number;
    after: number;
    delta: number;
  }>;
}

export function analyzeReplacementRules(
  rules: ReplacementRule[],
  stats: MaterialStats | null,
  palette: PaletteEntry[],
  format: SchematicFormat
): ReplacementPreview {
  const perRule = new Map<string, RuleAnalysis>();
  const warnings: string[] = [];
  const sourceOccurrences = new Map<string, number>();

  const validNormalized = rules.map((r) => ({
    ...r,
    src: r.sourceBlockId ? normalizeBlockId(r.sourceBlockId) : '',
    dst: r.targetBlockId ? normalizeBlockId(r.targetBlockId) : '',
  }));

  for (const r of validNormalized) {
    if (!r.src) continue;
    sourceOccurrences.set(r.src, (sourceOccurrences.get(r.src) ?? 0) + 1);
  }

  const conflictSources = Array.from(sourceOccurrences.entries())
    .filter(([, count]) => count > 1)
    .map(([id]) => id);

  if (conflictSources.length > 0) {
    warnings.push(
      `Conflicting duplicate source rule(s): ${conflictSources
        .map((id) => formatBlockDisplayName(id))
        .join(', ')}. Each source block can only have one replacement rule.`
    );
  }

  // Map source -> rule for cascade inspection
  const sourceToRule = new Map<string, { src: string; dst: string }>();
  for (const r of validNormalized) {
    if (r.src && r.dst && r.src !== r.dst && !sourceToRule.has(r.src)) {
      sourceToRule.set(r.src, { src: r.src, dst: r.dst });
    }
  }

  const cascadePairs: Array<{ from: string; via: string; to: string }> = [];
  const qtyMap = new Map<string, number>();
  if (stats) {
    for (const m of stats.materials) {
      qtyMap.set(m.blockId, m.quantity);
    }
  }

  // Track projected before/after quantities
  const projected = new Map<string, number>(qtyMap);
  let totalAffectedBlocks = 0;
  const touchedIds = new Set<string>();

  for (const r of validNormalized) {
    const isSelfReplace = Boolean(r.src && r.dst && r.src === r.dst);
    const isDuplicateSource = Boolean(r.src && conflictSources.includes(r.src));
    const currentQty = r.src ? qtyMap.get(r.src) ?? 0 : 0;
    const isMissingSource = Boolean(r.src && currentQty === 0);
    const cascadeTargets: string[] = [];
    const droppedSet = new Set<string>();
    const legacyUnsupported = Boolean(
      r.dst && format === 'schematic' && !hasLegacyMapping(r.dst)
    );

    if (r.src && r.dst && !isSelfReplace && currentQty > 0) {
      // Detect cascade possibility (rule A dst is rule B src)
      const downstream = sourceToRule.get(r.dst);
      if (downstream) {
        cascadeTargets.push(downstream.dst);
        cascadePairs.push({ from: r.src, via: r.dst, to: downstream.dst });
      }

      // Check dropped block state properties
      for (const p of palette) {
        if (p.blockId !== r.src) continue;
        const { droppedKeys } = transferBlockStateProperties(
          p.properties,
          r.dst,
          r.preserveStates
        );
        droppedKeys.forEach((k) => droppedSet.add(k));
      }

      if (droppedSet.size > 0) {
        warnings.push(
          `${formatBlockDisplayName(r.src)} → ${formatBlockDisplayName(r.dst)}: incompatible propert${
            droppedSet.size > 1 ? 'ies' : 'y'
          } [${Array.from(droppedSet).join(', ')}] will use default state.`
        );
      }
      if (legacyUnsupported) {
        warnings.push(
          `Legacy .schematic format does not have a numeric ID for "${r.dst}". Export will fail unless you choose a legacy-compatible block.`
        );
      }

      if (!isDuplicateSource) {
        totalAffectedBlocks += currentQty;
        projected.set(r.src, (projected.get(r.src) ?? 0) - currentQty);
        projected.set(r.dst, (projected.get(r.dst) ?? 0) + currentQty);
        touchedIds.add(r.src);
        touchedIds.add(r.dst);
      }
    }

    perRule.set(r.id, {
      ruleId: r.id,
      sourceBlockId: r.src,
      targetBlockId: r.dst,
      affectedCount: isSelfReplace ? 0 : currentQty,
      isSelfReplace,
      isDuplicateSource,
      isMissingSource,
      cascadeTargets,
      droppedProperties: Array.from(droppedSet),
      legacyUnsupported,
    });
  }

  if (cascadePairs.length > 0) {
    warnings.push(
      `Snapshot protection active: ${cascadePairs
        .map(
          (c) =>
            `${formatBlockDisplayName(c.from)} → ${formatBlockDisplayName(
              c.via
            )} will NOT cascade into ${formatBlockDisplayName(c.to)}`
        )
        .join('; ')}. All rules read from the current snapshot simultaneously.`
    );
  }

  const summaryLines = Array.from(touchedIds)
    .map((id) => {
      const before = qtyMap.get(id) ?? 0;
      const after = projected.get(id) ?? 0;
      return {
        blockId: id,
        name: formatBlockDisplayName(id),
        before,
        after,
        delta: after - before,
      };
    })
    .sort((a, b) => a.delta - b.delta);

  return {
    perRule,
    totalAffectedBlocks,
    conflictSources,
    hasBlockingConflict: conflictSources.length > 0,
    cascadePairs,
    warnings,
    summaryLines,
  };
}

export interface SnapshotReplaceResult {
  nextBlocks: Uint32Array;
  nextPalette: PaletteEntry[];
  changes: Uint32Array;
  affectedCount: number;
  appliedSourceIds: string[];
  appliedTargetIds: string[];
  warnings: string[];
}

/**
 * Execute all replacement rules simultaneously against the snapshot `currentBlocks`.
 * Each voxel is evaluated at most ONCE — impossible to cascade.
 */
export function executeSnapshotReplacements(
  currentBlocks: Uint32Array,
  currentPalette: PaletteEntry[],
  rules: Array<Omit<ReplacementRule, 'id'>>,
  format: SchematicFormat
): SnapshotReplaceResult {
  // Check duplicate sources
  const seenSources = new Set<string>();
  const normalizedRules: Array<{
    src: string;
    dst: string;
    preserveStates: boolean;
  }> = [];

  for (const r of rules) {
    if (!r.sourceBlockId || !r.targetBlockId) continue;
    const src = normalizeBlockId(r.sourceBlockId);
    const dst = normalizeBlockId(r.targetBlockId);
    if (src === dst) continue;
    if (seenSources.has(src)) {
      throw new Error(
        `Conflicting duplicate replacement rules for "${src}". Remove or merge duplicate source rules before applying.`
      );
    }
    seenSources.add(src);
    normalizedRules.push({ src, dst, preserveStates: r.preserveStates });
  }

  const nextPalette = currentPalette.map((p) => ({
    ...p,
    properties: { ...p.properties },
  }));
  const stateToPid = new Map<string, number>();
  nextPalette.forEach((p, idx) => {
    if (!stateToPid.has(p.stateString)) stateToPid.set(p.stateString, idx);
  });

  const getOrAddPid = (blockId: string, properties: Record<string, string>): number => {
    const entry = createPaletteEntry(blockId, properties);
    const existing = stateToPid.get(entry.stateString);
    if (existing !== undefined) return existing;
    const pid = nextPalette.length;
    nextPalette.push(entry);
    stateToPid.set(entry.stateString, pid);
    return pid;
  };

  const warnings: string[] = [];
  // Single combined map from ORIGINAL snapshot palette ID -> FINAL target palette ID
  const pidMap = new Map<number, number>();
  const pidToRuleMeta = new Map<number, { src: string; dst: string }>();

  for (const rule of normalizedRules) {
    if (format === 'schematic' && !hasLegacyMapping(rule.dst)) {
      warnings.push(
        `Warning: "${rule.dst}" has no legacy numeric ID in .schematic format. Export to .schematic will warn unless a legacy-compatible block is chosen.`
      );
    }

    const droppedSet = new Set<string>();
    // IMPORTANT: Iterate ONLY over original currentPalette.length so newly added target PIDs
    // can NEVER be matched by a later rule in the same batch!
    for (let pid = 0; pid < currentPalette.length; pid++) {
      const origEntry = currentPalette[pid];
      if (origEntry.blockId !== rule.src) continue;
      const { properties, droppedKeys } = transferBlockStateProperties(
        origEntry.properties,
        rule.dst,
        rule.preserveStates
      );
      droppedKeys.forEach((k) => droppedSet.add(k));
      const targetPid = getOrAddPid(rule.dst, properties);
      if (targetPid !== pid) {
        pidMap.set(pid, targetPid);
        pidToRuleMeta.set(pid, { src: rule.src, dst: rule.dst });
      }
    }

    if (droppedSet.size > 0) {
      warnings.push(
        `${formatBlockDisplayName(rule.src)} → ${formatBlockDisplayName(
          rule.dst
        )}: property [${Array.from(droppedSet).join(
          ', '
        )}] cannot be transferred; used valid default state.`
      );
    }
  }

  const nextBlocks = new Uint32Array(currentBlocks);
  const changesArr: number[] = [];
  const appliedSources = new Set<string>();
  const appliedTargets = new Set<string>();

  if (pidMap.size > 0) {
    for (let i = 0; i < currentBlocks.length; i++) {
      const origPid = currentBlocks[i];
      const newPid = pidMap.get(origPid);
      if (newPid !== undefined && newPid !== origPid) {
        changesArr.push(i, origPid, newPid);
        nextBlocks[i] = newPid;
        const meta = pidToRuleMeta.get(origPid);
        if (meta) {
          appliedSources.add(meta.src);
          appliedTargets.add(meta.dst);
        }
      }
    }
  }

  return {
    nextBlocks,
    nextPalette,
    changes: new Uint32Array(changesArr),
    affectedCount: changesArr.length / 3,
    appliedSourceIds: Array.from(appliedSources),
    appliedTargetIds: Array.from(appliedTargets),
    warnings,
  };
}
