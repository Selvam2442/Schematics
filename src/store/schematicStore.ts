import { create } from 'zustand';
import {
  formatBlockDisplayName,
  isAirBlock,
  normalizeBlockId,
} from '../core/blockStates';
import { executeSnapshotReplacements } from '../core/replacementEngine';
import { computeMaterials, type MaterialStats } from '../core/materialAnalyzer';
import { workerClient } from '../core/workerClient';
import type {
  EditAction,
  ExportHistoryEntry,
  MaterialCategory,
  NavSection,
  PaletteEntry,
  ParsedSchematic,
  ReplacementRule,
  SelectedVoxelInfo,
  SortMode,
} from '../core/types';

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
}

export interface AppSettings {
  stackSize: number;
  confirmDestructive: boolean;
  defaultSortMode: SortMode;
  showAirByDefault: boolean;
  enableVoxelOutlines: boolean;
  showGridByDefault: boolean;
  preserveStatesByDefault: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
  stackSize: 64,
  confirmDestructive: true,
  defaultSortMode: 'qty-desc',
  showAirByDefault: false,
  enableVoxelOutlines: false,
  showGridByDefault: true,
  preserveStatesByDefault: true,
};

const HISTORY_STORAGE_KEY = 'schemcraft_export_history_v1';
const SETTINGS_STORAGE_KEY = 'schemcraft_settings_v1';

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadExportHistory(): ExportHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 100) : [];
  } catch {
    return [];
  }
}

function triggerDownload(bytes: Uint8Array | string, fileName: string, mime: string) {
  const blob =
    typeof bytes === 'string'
      ? new Blob([bytes], { type: mime })
      : new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
          type: mime,
        });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface SchematicStoreState {
  activeSection: NavSection;
  setActiveSection: (s: NavSection) => void;

  // Loading / Processing
  isProcessing: boolean;
  processStage: string;
  processPercent: number;
  error: string | null;
  clearError: () => void;

  // Loaded schematic (originals NEVER mutated)
  schematic: ParsedSchematic | null;
  currentBlocks: Uint32Array | null;
  currentPalette: PaletteEntry[];
  /** Incremented whenever currentBlocks changes so Three.js & UI update instantly */
  revision: number;
  stats: MaterialStats | null;
  originalStats: MaterialStats | null;

  // Edit stats & history
  history: EditAction[];
  redoStack: EditAction[];
  removedCountTotal: number;
  replacedCountTotal: number;

  // 3D Viewer state
  previewMode: 'after' | 'before';
  setPreviewMode: (m: 'after' | 'before') => void;
  highlightedBlockIds: string[];
  toggleHighlightBlock: (blockId: string) => void;
  setHighlightedBlockIds: (ids: string[]) => void;
  clearHighlights: () => void;
  selectedVoxel: SelectedVoxelInfo | null;
  setSelectedVoxel: (v: SelectedVoxelInfo | null) => void;
  hiddenLayers: number[];
  toggleLayerVisibility: (y: number) => void;
  setHiddenLayers: (layers: number[]) => void;
  layerRange: [number, number];
  setLayerRange: (range: [number, number]) => void;

  // Shared Quick Replace prefill & Material Filter state (syncs Accordion sections & views)
  quickReplaceSource: string;
  setQuickReplaceSource: (blockId: string) => void;
  materialFilters: {
    search: string;
    sortMode: SortMode;
    showAir: boolean;
    hideZero: boolean;
    groupByCategory: boolean;
    compactView: boolean;
    selectedCategories: MaterialCategory[];
  };
  updateMaterialFilters: (
    partial: Partial<{
      search: string;
      sortMode: SortMode;
      showAir: boolean;
      hideZero: boolean;
      groupByCategory: boolean;
      compactView: boolean;
      selectedCategories: MaterialCategory[];
    }>
  ) => void;
  resetMaterialFilters: () => void;

  // Persisted export history & settings
  exportHistory: ExportHistoryEntry[];
  addExportHistory: (entry: Omit<ExportHistoryEntry, 'id' | 'timestamp'>) => void;
  clearExportHistory: () => void;
  settings: AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => void;

  // Toasts
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Core actions
  loadFile: (file: File) => Promise<void>;
  loadBytes: (bytes: Uint8Array, fileName: string) => Promise<void>;
  cancelProcessing: () => void;
  closeSchematic: () => void;

  removeBlockTypes: (blockIds: string[]) => number;
  applyReplacements: (rules: Omit<ReplacementRule, 'id'>[]) => {
    totalReplaced: number;
    warnings: string[];
  };
  undo: () => void;
  redo: () => void;
  resetToOriginal: () => void;

  exportModified: () => Promise<boolean>;
  downloadOriginal: () => void;
  downloadTextFile: (
    content: string,
    fileName: string,
    mime: string,
    exportType: 'txt' | 'csv' | 'json'
  ) => void;
}

function recalcEditTotals(history: EditAction[]) {
  let removed = 0;
  let replaced = 0;
  for (const act of history) {
    if (act.type === 'remove') removed += act.affectedCount;
    else replaced += act.affectedCount;
  }
  return { removed, replaced };
}

export const useSchematicStore = create<SchematicStoreState>((set, get) => ({
  activeSection: 'dashboard',
  setActiveSection: (s) => set({ activeSection: s }),

  isProcessing: false,
  processStage: '',
  processPercent: 0,
  error: null,
  clearError: () => set({ error: null }),

  schematic: null,
  currentBlocks: null,
  currentPalette: [],
  revision: 0,
  stats: null,
  originalStats: null,

  history: [],
  redoStack: [],
  removedCountTotal: 0,
  replacedCountTotal: 0,

  previewMode: 'after',
  setPreviewMode: (m) => set({ previewMode: m }),
  highlightedBlockIds: [],
  toggleHighlightBlock: (blockId) => {
    const norm = normalizeBlockId(blockId);
    const cur = get().highlightedBlockIds;
    if (cur.includes(norm)) {
      set({ highlightedBlockIds: cur.filter((x) => x !== norm) });
    } else {
      set({ highlightedBlockIds: [...cur, norm] });
    }
  },
  setHighlightedBlockIds: (ids) =>
    set({ highlightedBlockIds: Array.from(new Set(ids.map(normalizeBlockId))) }),
  clearHighlights: () => set({ highlightedBlockIds: [] }),
  selectedVoxel: null,
  setSelectedVoxel: (v) => set({ selectedVoxel: v }),
  hiddenLayers: [],
  toggleLayerVisibility: (y) => {
    const cur = get().hiddenLayers;
    if (cur.includes(y)) {
      set({ hiddenLayers: cur.filter((l) => l !== y) });
    } else {
      set({ hiddenLayers: [...cur, y] });
    }
  },
  setHiddenLayers: (layers) => set({ hiddenLayers: layers }),
  layerRange: [0, 0],
  setLayerRange: (range) => set({ layerRange: range }),

  quickReplaceSource: '',
  setQuickReplaceSource: (blockId) => set({ quickReplaceSource: blockId }),
  materialFilters: {
    search: '',
    sortMode: loadSettings().defaultSortMode,
    showAir: loadSettings().showAirByDefault,
    hideZero: true,
    groupByCategory: false,
    compactView: false,
    selectedCategories: [],
  },
  updateMaterialFilters: (partial) =>
    set((st) => ({ materialFilters: { ...st.materialFilters, ...partial } })),
  resetMaterialFilters: () =>
    set((st) => ({
      materialFilters: {
        search: '',
        sortMode: st.settings.defaultSortMode,
        showAir: st.settings.showAirByDefault,
        hideZero: true,
        groupByCategory: false,
        compactView: false,
        selectedCategories: [],
      },
    })),

  exportHistory: loadExportHistory(),
  addExportHistory: (entry) => {
    const next: ExportHistoryEntry[] = [
      { ...entry, id: crypto.randomUUID(), timestamp: Date.now() },
      ...get().exportHistory,
    ].slice(0, 100);
    set({ exportHistory: next });
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  },
  clearExportHistory: () => {
    set({ exportHistory: [] });
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // ignore
    }
  },

  settings: loadSettings(),
  updateSettings: (partial) => {
    const next = { ...get().settings, ...partial };
    set({ settings: next });
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    // Recalculate stacks if stackSize changed
    const { currentBlocks, currentPalette, schematic } = get();
    if (partial.stackSize && currentBlocks && schematic) {
      set({
        stats: computeMaterials(currentBlocks, currentPalette, next.stackSize),
        originalStats: computeMaterials(schematic.blocks, schematic.palette, next.stackSize),
      });
    }
  },

  toasts: [],
  pushToast: (toast) => {
    const id = crypto.randomUUID();
    set((st) => ({ toasts: [...st.toasts.slice(-4), { ...toast, id }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, toast.kind === 'error' ? 7000 : 4500);
  },
  dismissToast: (id) =>
    set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })),

  loadFile: async (file: File) => {
    const lower = file.name.toLowerCase();
    if (
      !lower.endsWith('.schem') &&
      !lower.endsWith('.nbt') &&
      !lower.endsWith('.schematic')
    ) {
      const msg = `Unsupported file extension "${file.name}". Please upload a .schem, .nbt, or .schematic file.`;
      set({ error: msg });
      get().pushToast({ kind: 'error', title: 'Unsupported Format', description: msg });
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      await get().loadBytes(new Uint8Array(buf), file.name);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ error: msg, isProcessing: false });
      get().pushToast({ kind: 'error', title: 'Failed to Read File', description: msg });
    }
  },

  loadBytes: async (bytes: Uint8Array, fileName: string) => {
    set({
      isProcessing: true,
      processStage: 'Preparing schematic...',
      processPercent: 10,
      error: null,
    });
    try {
      const parsed = await workerClient.parseFile(bytes, fileName, (stage, percent) => {
        set({ processStage: stage, processPercent: percent });
      });

      const stackSize = get().settings.stackSize;
      const currentBlocks = new Uint32Array(parsed.blocks);
      const currentPalette = parsed.palette.map((p) => ({
        ...p,
        properties: { ...p.properties },
      }));
      const originalStats = computeMaterials(parsed.blocks, parsed.palette, stackSize);
      const stats = computeMaterials(currentBlocks, currentPalette, stackSize);

      set({
        schematic: parsed,
        currentBlocks,
        currentPalette,
        revision: get().revision + 1,
        stats,
        originalStats,
        history: [],
        redoStack: [],
        removedCountTotal: 0,
        replacedCountTotal: 0,
        highlightedBlockIds: [],
        selectedVoxel: null,
        hiddenLayers: [],
        layerRange: [0, Math.max(0, parsed.metadata.height - 1)],
        previewMode: 'after',
        isProcessing: false,
        processStage: '',
        processPercent: 100,
      });

      get().pushToast({
        kind: 'success',
        title: `Loaded ${parsed.fileName}`,
        description: `${parsed.metadata.formatLabel} · ${parsed.metadata.width}×${parsed.metadata.height}×${parsed.metadata.length} · ${stats.nonAirBlocks.toLocaleString()} blocks`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ isProcessing: false, processStage: '', processPercent: 0, error: msg });
      get().pushToast({ kind: 'error', title: 'Schematic Load Failed', description: msg });
    }
  },

  cancelProcessing: () => {
    workerClient.cancelActive();
    set({ isProcessing: false, processStage: '', processPercent: 0 });
    get().pushToast({ kind: 'info', title: 'Cancelled', description: 'Operation aborted.' });
  },

  closeSchematic: () => {
    set({
      schematic: null,
      currentBlocks: null,
      currentPalette: [],
      stats: null,
      originalStats: null,
      history: [],
      redoStack: [],
      removedCountTotal: 0,
      replacedCountTotal: 0,
      highlightedBlockIds: [],
      selectedVoxel: null,
      hiddenLayers: [],
      error: null,
    });
  },

  removeBlockTypes: (blockIds: string[]) => {
    const { schematic, currentBlocks, currentPalette, history, settings } = get();
    if (!schematic || !currentBlocks || blockIds.length === 0) return 0;

    const targetSet = new Set(blockIds.map(normalizeBlockId).filter((id) => !isAirBlock(id)));
    if (targetSet.size === 0) return 0;

    const airIdx = schematic.airPaletteIndex;
    const targetPids = new Set<number>();
    for (let pid = 0; pid < currentPalette.length; pid++) {
      if (targetSet.has(currentPalette[pid].blockId)) {
        targetPids.add(pid);
      }
    }
    if (targetPids.size === 0) return 0;

    const nextBlocks = new Uint32Array(currentBlocks);
    const changesArr: number[] = [];

    for (let i = 0; i < nextBlocks.length; i++) {
      const oldPid = nextBlocks[i];
      if (targetPids.has(oldPid) && oldPid !== airIdx) {
        changesArr.push(i, oldPid, airIdx);
        nextBlocks[i] = airIdx;
      }
    }

    const affectedCount = changesArr.length / 3;
    if (affectedCount === 0) return 0;

    const idsArr = Array.from(targetSet);
    const label =
      idsArr.length === 1
        ? `Removed ${formatBlockDisplayName(idsArr[0])}`
        : `Removed ${idsArr.length} block types`;
    const detail = `${affectedCount.toLocaleString()} blocks converted to minecraft:air (${idsArr
      .slice(0, 3)
      .join(', ')}${idsArr.length > 3 ? ` +${idsArr.length - 3} more` : ''})`;

    const action: EditAction = {
      id: crypto.randomUUID(),
      type: 'remove',
      timestamp: Date.now(),
      label,
      detail,
      affectedCount,
      changes: new Uint32Array(changesArr),
      warnings: [],
      sourceBlockIds: idsArr,
      targetBlockId: 'minecraft:air',
    };

    const nextHistory = [...history, action];
    const totals = recalcEditTotals(nextHistory);
    const stats = computeMaterials(nextBlocks, currentPalette, settings.stackSize);

    set({
      currentBlocks: nextBlocks,
      revision: get().revision + 1,
      stats,
      history: nextHistory,
      redoStack: [],
      removedCountTotal: totals.removed,
      replacedCountTotal: totals.replaced,
      previewMode: 'after',
      highlightedBlockIds: get().highlightedBlockIds.filter((id) => !targetSet.has(id)),
      selectedVoxel: null,
    });

    get().pushToast({
      kind: 'success',
      title: label,
      description: `${affectedCount.toLocaleString()} blocks removed · dimensions preserved.`,
    });

    return affectedCount;
  },

  applyReplacements: (rules) => {
    const { schematic, currentBlocks, currentPalette, history, settings } = get();
    if (!schematic || !currentBlocks || rules.length === 0) {
      return { totalReplaced: 0, warnings: [] };
    }

    let result;
    try {
      result = executeSnapshotReplacements(
        currentBlocks,
        currentPalette,
        rules,
        schematic.metadata.format
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      get().pushToast({
        kind: 'error',
        title: 'Conflicting replacement rules',
        description: msg,
      });
      return { totalReplaced: 0, warnings: [msg] };
    }

    const totalReplaced = result.affectedCount;
    if (totalReplaced === 0) {
      get().pushToast({
        kind: 'info',
        title: 'No matching blocks replaced',
        description: 'None of the selected source blocks matched active blocks.',
      });
      return { totalReplaced: 0, warnings: result.warnings };
    }

    const label =
      result.appliedSourceIds.length === 1 && result.appliedTargetIds.length === 1
        ? `Replaced ${formatBlockDisplayName(
            result.appliedSourceIds[0]
          )} → ${formatBlockDisplayName(result.appliedTargetIds[0])}`
        : `Replaced ${result.appliedSourceIds.length} block types`;

    const action: EditAction = {
      id: crypto.randomUUID(),
      type: 'replace',
      timestamp: Date.now(),
      label,
      detail: `${totalReplaced.toLocaleString()} blocks updated (atomic snapshot)`,
      affectedCount: totalReplaced,
      changes: result.changes,
      warnings: result.warnings,
      sourceBlockIds: result.appliedSourceIds,
      targetBlockId: result.appliedTargetIds[0],
    };

    const nextHistory = [...history, action];
    const totals = recalcEditTotals(nextHistory);
    const stats = computeMaterials(
      result.nextBlocks,
      result.nextPalette,
      settings.stackSize
    );

    set({
      currentBlocks: result.nextBlocks,
      currentPalette: result.nextPalette,
      revision: get().revision + 1,
      stats,
      history: nextHistory,
      redoStack: [],
      removedCountTotal: totals.removed,
      replacedCountTotal: totals.replaced,
      previewMode: 'after',
      selectedVoxel: null,
      quickReplaceSource: '',
    });

    get().pushToast({
      kind: result.warnings.length > 0 ? 'warning' : 'success',
      title: label,
      description: `${totalReplaced.toLocaleString()} blocks replaced${
        result.warnings.length > 0
          ? ` (${result.warnings.length} note${result.warnings.length > 1 ? 's' : ''})`
          : ''
      }.`,
    });

    return { totalReplaced, warnings: result.warnings };
  },

  undo: () => {
    const { currentBlocks, currentPalette, history, redoStack, settings } = get();
    if (!currentBlocks || history.length === 0) return;

    const action = history[history.length - 1];
    const nextBlocks = new Uint32Array(currentBlocks);
    // Apply reverse changes in reverse order so chained multi-rule edits unwind identically
    for (let i = action.changes.length - 3; i >= 0; i -= 3) {
      const idx = action.changes[i];
      const oldPid = action.changes[i + 1];
      nextBlocks[idx] = oldPid;
    }

    const nextHistory = history.slice(0, -1);
    const totals = recalcEditTotals(nextHistory);
    const stats = computeMaterials(nextBlocks, currentPalette, settings.stackSize);

    set({
      currentBlocks: nextBlocks,
      revision: get().revision + 1,
      stats,
      history: nextHistory,
      redoStack: [...redoStack, action],
      removedCountTotal: totals.removed,
      replacedCountTotal: totals.replaced,
      selectedVoxel: null,
    });

    get().pushToast({ kind: 'info', title: `Undone: ${action.label}` });
  },

  redo: () => {
    const { currentBlocks, currentPalette, history, redoStack, settings } = get();
    if (!currentBlocks || redoStack.length === 0) return;

    const action = redoStack[redoStack.length - 1];
    const nextBlocks = new Uint32Array(currentBlocks);
    for (let i = 0; i < action.changes.length; i += 3) {
      const idx = action.changes[i];
      const newPid = action.changes[i + 2];
      nextBlocks[idx] = newPid;
    }

    const nextHistory = [...history, action];
    const totals = recalcEditTotals(nextHistory);
    const stats = computeMaterials(nextBlocks, currentPalette, settings.stackSize);

    set({
      currentBlocks: nextBlocks,
      revision: get().revision + 1,
      stats,
      history: nextHistory,
      redoStack: redoStack.slice(0, -1),
      removedCountTotal: totals.removed,
      replacedCountTotal: totals.replaced,
      selectedVoxel: null,
    });

    get().pushToast({ kind: 'info', title: `Redone: ${action.label}` });
  },

  resetToOriginal: () => {
    const { schematic, settings } = get();
    if (!schematic) return;
    const currentBlocks = new Uint32Array(schematic.blocks);
    const currentPalette = schematic.palette.map((p) => ({
      ...p,
      properties: { ...p.properties },
    }));
    const stats = computeMaterials(currentBlocks, currentPalette, settings.stackSize);

    set({
      currentBlocks,
      currentPalette,
      revision: get().revision + 1,
      stats,
      history: [],
      redoStack: [],
      removedCountTotal: 0,
      replacedCountTotal: 0,
      highlightedBlockIds: [],
      selectedVoxel: null,
      previewMode: 'after',
    });

    get().pushToast({
      kind: 'success',
      title: 'Reset to original schematic',
      description: 'All edits reverted. Original uploaded file untouched.',
    });
  },

  exportModified: async () => {
    const { schematic, currentBlocks, currentPalette } = get();
    if (!schematic || !currentBlocks) return false;

    set({
      isProcessing: true,
      processStage: 'Validating & exporting schematic...',
      processPercent: 20,
      error: null,
    });

    try {
      const result = await workerClient.exportSchematic(
        schematic.originalBytes,
        schematic.fileName,
        currentBlocks,
        currentPalette,
        schematic.blocks,
        (stage, percent) => set({ processStage: stage, processPercent: percent })
      );

      triggerDownload(result.bytes, result.fileName, 'application/octet-stream');

      get().addExportHistory({
        fileName: result.fileName,
        originalFileName: schematic.fileName,
        format: result.format,
        fileSize: result.bytes.byteLength,
        exportType: 'modified-schematic',
        dimensions: `${result.validationSummary.width}×${result.validationSummary.height}×${result.validationSummary.length}`,
        nonAirBlocks: result.validationSummary.nonAirBlocks,
        validated: result.validated,
        note: result.warnings.join(' | ') || undefined,
      });

      set({ isProcessing: false, processStage: '', processPercent: 100 });
      get().pushToast({
        kind: result.warnings.length > 0 ? 'warning' : 'success',
        title: `Exported ${result.fileName}`,
        description: `Verified ${result.validationSummary.width}×${result.validationSummary.height}×${result.validationSummary.length} · ${result.validationSummary.nonAirBlocks.toLocaleString()} blocks`,
      });
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ isProcessing: false, processStage: '', processPercent: 0, error: msg });
      get().pushToast({ kind: 'error', title: 'Export Failed', description: msg });
      return false;
    }
  },

  downloadOriginal: () => {
    const { schematic, originalStats } = get();
    if (!schematic) return;
    triggerDownload(schematic.originalBytes, schematic.fileName, 'application/octet-stream');
    get().addExportHistory({
      fileName: schematic.fileName,
      originalFileName: schematic.fileName,
      format: schematic.metadata.format,
      fileSize: schematic.originalBytes.byteLength,
      exportType: 'original-copy',
      dimensions: `${schematic.metadata.width}×${schematic.metadata.height}×${schematic.metadata.length}`,
      nonAirBlocks: originalStats?.nonAirBlocks,
      validated: true,
    });
    get().pushToast({
      kind: 'success',
      title: 'Original copy downloaded',
      description: schematic.fileName,
    });
  },

  downloadTextFile: (content, fileName, mime, exportType) => {
    const { schematic } = get();
    const enc = new TextEncoder().encode(content);
    triggerDownload(content, fileName, mime);
    get().addExportHistory({
      fileName,
      originalFileName: schematic?.fileName ?? 'unknown',
      format: schematic?.metadata.format ?? 'schem',
      fileSize: enc.byteLength,
      exportType,
      validated: true,
    });
    get().pushToast({ kind: 'success', title: `Downloaded ${fileName}` });
  },
}));
