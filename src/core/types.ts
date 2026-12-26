export type SchematicFormat = 'schem' | 'nbt' | 'schematic';

export type MaterialCategory =
  | 'Stone & Building Blocks'
  | 'Wood & Planks'
  | 'Wool & Colored Blocks'
  | 'Glass & Transparent Blocks'
  | 'Ores & Minerals'
  | 'Redstone Components'
  | 'Decoration Blocks'
  | 'Nature & Plants'
  | 'Nether Blocks'
  | 'End Blocks'
  | 'Other';

export const MATERIAL_CATEGORIES: MaterialCategory[] = [
  'Stone & Building Blocks',
  'Wood & Planks',
  'Wool & Colored Blocks',
  'Glass & Transparent Blocks',
  'Ores & Minerals',
  'Redstone Components',
  'Decoration Blocks',
  'Nature & Plants',
  'Nether Blocks',
  'End Blocks',
  'Other',
];

export type BlockShape =
  | 'cube'
  | 'slab'
  | 'stair'
  | 'pane'
  | 'fence'
  | 'torch'
  | 'foliage'
  | 'carpet'
  | 'cross';

export interface BlockMeta {
  id: string;
  name: string;
  category: MaterialCategory;
  color: string;
  secondaryColor?: string;
  opacity: number;
  transparent: boolean;
  emissive: boolean;
  shape: BlockShape;
}

export interface PaletteEntry {
  /** Canonical full block state string, e.g. "minecraft:oak_stairs[facing=north,half=bottom]" */
  stateString: string;
  /** Base namespaced block ID, e.g. "minecraft:oak_stairs" */
  blockId: string;
  /** State properties map (empty if none) */
  properties: Record<string, string>;
  /** Legacy numeric info if loaded from .schematic */
  legacyId?: number;
  legacyData?: number;
}

export interface SchematicMetadata {
  format: SchematicFormat;
  formatLabel: string;
  version: number;
  dataVersion?: number;
  width: number;
  height: number;
  length: number;
  offset?: [number, number, number];
  entityCount: number;
  blockEntityCount: number;
  author?: string;
  name?: string;
  materials?: string;
  compression: 'gzip' | 'zlib' | 'none';
  hasMultiplePalettes?: boolean;
  notes: string[];
}

export interface ParsedSchematic {
  fileName: string;
  fileSize: number;
  metadata: SchematicMetadata;
  /** Exact raw file bytes kept untouched for "Download Original Copy" & export diffing */
  originalBytes: Uint8Array;
  /** Original palette entries (never mutated) */
  palette: PaletteEntry[];
  /**
   * Dense voxel array of size width * height * length.
   * Index formula: (y * length + z) * width + x
   * Values are indices into palette.
   */
  blocks: Uint32Array;
  /** Index of minecraft:air inside palette */
  airPaletteIndex: number;
}

export interface MaterialItem {
  blockId: string;
  name: string;
  category: MaterialCategory;
  quantity: number;
  percentage: number;
  percentageAll: number;
  stacks: number;
  remaining: number;
  color: string;
  stateCount: number;
  states: { stateString: string; count: number }[];
  isAir: boolean;
}

export interface EditAction {
  id: string;
  type: 'remove' | 'replace';
  timestamp: number;
  label: string;
  detail: string;
  affectedCount: number;
  /** Compact triples: [voxelIndex, oldPaletteIndex, newPaletteIndex] */
  changes: Uint32Array;
  warnings: string[];
  /** Any blockIds that were removed or replaced */
  sourceBlockIds: string[];
  targetBlockId?: string;
}

export interface ExportHistoryEntry {
  id: string;
  timestamp: number;
  fileName: string;
  originalFileName: string;
  format: SchematicFormat;
  fileSize: number;
  exportType: 'modified-schematic' | 'original-copy' | 'txt' | 'csv' | 'json';
  dimensions?: string;
  nonAirBlocks?: number;
  validated: boolean;
  note?: string;
}

export interface ReplacementRule {
  id: string;
  sourceBlockId: string;
  targetBlockId: string;
  preserveStates: boolean;
}

export type SortMode =
  | 'qty-desc'
  | 'qty-asc'
  | 'name-asc'
  | 'name-desc'
  | 'id-asc'
  | 'category'
  | 'stacks-desc'
  | 'pct-desc';

export type NavSection =
  | 'dashboard'
  | 'editor'
  | 'analyzer'
  | 'remover'
  | 'replacer'
  | 'history'
  | 'settings';

export interface SelectedVoxelInfo {
  x: number;
  y: number;
  z: number;
  voxelIndex: number;
  paletteIndex: number;
  entry: PaletteEntry;
  countInSchematic: number;
}
