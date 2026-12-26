/**
 * Format-specific Minecraft schematic parsers & lossless serializers.
 * Supports:
 *  - Sponge Schematic (.schem) Version 1, 2, and 3
 *  - Minecraft Structure NBT (.nbt)
 *  - Legacy MCEdit / Alpha Schematic (.schematic)
 */
import {
  getByteArray,
  getCompound,
  getInt,
  getIntArray,
  getList,
  getString,
  nbt,
  parseNbt,
  serializeNbt,
  TagType,
  type NbtCompound,
  type NbtRoot,
  type NbtTag,
} from './nbt';
import {
  createPaletteEntry,
  isAirBlock,
  normalizeBlockId,
  parseBlockState,
} from './blockStates';
import { legacyToModernId, modernToLegacyId } from './legacyBlockMap';
import type {
  PaletteEntry,
  ParsedSchematic,
  SchematicFormat,
  SchematicMetadata,
} from './types';

export function voxelIndex(x: number, y: number, z: number, width: number, length: number): number {
  return (y * length + z) * width + x;
}

export function decodeCoords(
  idx: number,
  width: number,
  length: number
): [number, number, number] {
  const layer = width * length;
  const y = Math.floor(idx / layer);
  const rem = idx - y * layer;
  const z = Math.floor(rem / width);
  const x = rem - z * width;
  return [x, y, z];
}

function readVarIntArray(bytes: Int8Array, expectedCount: number): Uint32Array {
  const out = new Uint32Array(expectedCount);
  let i = 0;
  let outIdx = 0;
  while (i < bytes.length && outIdx < expectedCount) {
    let value = 0;
    let shift = 0;
    while (true) {
      if (i >= bytes.length) {
        throw new Error(`Truncated VarInt in BlockData at voxel ${outIdx} / ${expectedCount}`);
      }
      const b = bytes[i++] & 0xff;
      value |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
      if (shift > 35) {
        throw new Error(`Malformed VarInt in BlockData at byte ${i}`);
      }
    }
    out[outIdx++] = value >>> 0;
  }
  if (outIdx !== expectedCount) {
    throw new Error(
      `BlockData count mismatch: decoded ${outIdx} voxels, expected ${expectedCount}.`
    );
  }
  return out;
}

function writeVarIntArray(values: Uint32Array): Int8Array {
  const out: number[] = [];
  for (let i = 0; i < values.length; i++) {
    let v = values[i] >>> 0;
    while ((v & ~0x7f) !== 0) {
      out.push((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    out.push(v & 0x7f);
  }
  const arr = new Int8Array(out.length);
  for (let i = 0; i < out.length; i++) {
    arr[i] = (out[i] << 24) >> 24;
  }
  return arr;
}

function ensureAirIndex(palette: PaletteEntry[]): number {
  const existing = palette.findIndex((p) => p.blockId === 'minecraft:air');
  if (existing !== -1) return existing;
  const idx = palette.length;
  palette.push(createPaletteEntry('minecraft:air', {}));
  return idx;
}

function parseSpongeSchem(
  root: NbtRoot,
  fileName: string,
  fileSize: number,
  originalBytes: Uint8Array
): ParsedSchematic {
  // Sponge v3 wraps Schematic inside root compound
  const innerV3 = getCompound(root.value, 'Schematic');
  const container = innerV3 ?? root.value;
  const version = getInt(container, 'Version') ?? (innerV3 ? 3 : 2);
  const dataVersion = getInt(container, 'DataVersion');
  const width = getInt(container, 'Width');
  const height = getInt(container, 'Height');
  const length = getInt(container, 'Length');

  if (!width || !height || !length || width <= 0 || height <= 0 || length <= 0) {
    throw new Error(
      `Invalid Sponge schematic dimensions: Width=${width}, Height=${height}, Length=${length}`
    );
  }
  const total = width * height * length;
  if (total > 16_777_216) {
    throw new Error(
      `Schematic dimensions ${width}×${height}×${length} (${total.toLocaleString()} voxels) exceed the 16M browser safety limit.`
    );
  }

  let paletteTag: NbtCompound | undefined;
  let blockDataTag: Int8Array | undefined;
  let blockEntitiesTag: { itemType: TagType; value: NbtTag[] } | undefined;

  if (version >= 3) {
    const blocksCompound = getCompound(container, 'Blocks');
    if (!blocksCompound) {
      throw new Error('Sponge v3 schematic is missing the "Blocks" compound tag.');
    }
    paletteTag = getCompound(blocksCompound, 'Palette');
    blockDataTag = getByteArray(blocksCompound, 'Data');
    blockEntitiesTag = getList(blocksCompound, 'BlockEntities');
  } else {
    paletteTag = getCompound(container, 'Palette');
    blockDataTag = getByteArray(container, 'BlockData');
    blockEntitiesTag =
      getList(container, 'BlockEntities') ?? getList(container, 'TileEntities');
  }

  if (!paletteTag) {
    throw new Error('Sponge schematic is missing a block "Palette" compound tag.');
  }
  if (!blockDataTag) {
    throw new Error('Sponge schematic is missing "BlockData" / "Blocks.Data" byte array.');
  }

  // Build ordered palette array indexed by numeric palette ID
  let maxId = -1;
  const rawEntries: Array<{ id: number; stateStr: string }> = [];
  for (const [stateStr, tag] of paletteTag.value.entries()) {
    if (tag.type !== TagType.Int && tag.type !== TagType.Short && tag.type !== TagType.Byte) {
      continue;
    }
    const id = tag.value;
    if (id < 0) throw new Error(`Negative palette ID ${id} for block "${stateStr}"`);
    if (id > maxId) maxId = id;
    rawEntries.push({ id, stateStr });
  }

  if (rawEntries.length === 0) {
    throw new Error('Sponge schematic palette is empty.');
  }

  const palette: PaletteEntry[] = new Array(maxId + 1);
  for (let i = 0; i <= maxId; i++) {
    palette[i] = createPaletteEntry('minecraft:air', {});
  }
  for (const { id, stateStr } of rawEntries) {
    const parsed = parseBlockState(stateStr);
    palette[id] = {
      stateString: stateStr,
      blockId: parsed.blockId,
      properties: parsed.properties,
    };
  }

  const blocks = readVarIntArray(blockDataTag, total);
  for (let i = 0; i < blocks.length; i++) {
    if (blocks[i] >= palette.length) {
      throw new Error(
        `BlockData references out-of-range palette index ${blocks[i]} (palette size ${palette.length}).`
      );
    }
  }

  const airPaletteIndex = ensureAirIndex(palette);
  const offsetArr = getIntArray(container, 'Offset');
  const offset: [number, number, number] | undefined =
    offsetArr && offsetArr.length === 3 ? [offsetArr[0], offsetArr[1], offsetArr[2]] : undefined;
  const entitiesTag = getList(container, 'Entities');
  const metaComp = getCompound(container, 'Metadata');

  const notes: string[] = [];
  if (root.compression === 'none') {
    notes.push('Uploaded file was uncompressed; export preserves original uncompressed mode.');
  }

  const metadata: SchematicMetadata = {
    format: 'schem',
    formatLabel: `Sponge Schematic v${version}`,
    version,
    dataVersion,
    width,
    height,
    length,
    offset,
    entityCount: entitiesTag?.value.length ?? 0,
    blockEntityCount: blockEntitiesTag?.value.length ?? 0,
    author: metaComp ? getString(metaComp, 'Author') : undefined,
    name: metaComp ? getString(metaComp, 'Name') : undefined,
    compression: root.compression,
    notes,
  };

  return {
    fileName,
    fileSize,
    metadata,
    originalBytes,
    palette,
    blocks,
    airPaletteIndex,
  };
}

function parseStructureNbt(
  root: NbtRoot,
  fileName: string,
  fileSize: number,
  originalBytes: Uint8Array
): ParsedSchematic {
  const sizeList = getList(root.value, 'size');
  if (!sizeList || sizeList.value.length !== 3) {
    throw new Error('Structure NBT file is missing a valid 3-element "size" list.');
  }
  const width = (sizeList.value[0] as { value: number }).value;
  const height = (sizeList.value[1] as { value: number }).value;
  const length = (sizeList.value[2] as { value: number }).value;

  if (!width || !height || !length || width <= 0 || height <= 0 || length <= 0) {
    throw new Error(`Invalid Structure NBT dimensions: ${width}×${height}×${length}`);
  }
  const total = width * height * length;
  if (total > 16_777_216) {
    throw new Error(
      `Structure dimensions ${width}×${height}×${length} exceed the 16M browser safety limit.`
    );
  }

  const singlePalette = getList(root.value, 'palette');
  const multiPalettes = getList(root.value, 'palettes');
  let paletteList = singlePalette;
  let hasMultiplePalettes = false;
  if (!paletteList && multiPalettes && multiPalettes.value.length > 0) {
    const first = multiPalettes.value[0];
    if (first.type === TagType.List) {
      paletteList = { itemType: first.itemType, value: first.value };
      hasMultiplePalettes = multiPalettes.value.length > 1;
    }
  }
  if (!paletteList) {
    throw new Error('Structure NBT file is missing a "palette" (or "palettes") list.');
  }

  const palette: PaletteEntry[] = paletteList.value.map((entryTag) => {
    if (entryTag.type !== TagType.Compound) {
      return createPaletteEntry('minecraft:air', {});
    }
    const name = getString(entryTag, 'Name') ?? 'minecraft:air';
    const propsComp = getCompound(entryTag, 'Properties');
    const properties: Record<string, string> = {};
    if (propsComp) {
      for (const [pk, pv] of propsComp.value.entries()) {
        if (pv.type === TagType.String) {
          properties[pk] = pv.value;
        }
      }
    }
    return createPaletteEntry(name, properties);
  });

  const airPaletteIndex = ensureAirIndex(palette);
  const blocks = new Uint32Array(total);
  blocks.fill(airPaletteIndex);

  const blocksList = getList(root.value, 'blocks');
  let blockEntityCount = 0;
  if (blocksList) {
    for (const blockTag of blocksList.value) {
      if (blockTag.type !== TagType.Compound) continue;
      const posList = getList(blockTag, 'pos');
      const state = getInt(blockTag, 'state');
      if (!posList || posList.value.length !== 3 || state === undefined) continue;
      const x = (posList.value[0] as { value: number }).value;
      const y = (posList.value[1] as { value: number }).value;
      const z = (posList.value[2] as { value: number }).value;
      if (x < 0 || x >= width || y < 0 || y >= height || z < 0 || z >= length) continue;
      if (state < 0 || state >= palette.length) continue;
      blocks[voxelIndex(x, y, z, width, length)] = state;
      if (blockTag.value.has('nbt')) blockEntityCount++;
    }
  }

  const entitiesList = getList(root.value, 'entities');
  const notes: string[] = [];
  if (hasMultiplePalettes) {
    notes.push(
      'File contains multiple variant palettes ("palettes"). Viewing primary palette; edits apply consistently across variants where possible.'
    );
  }

  const metadata: SchematicMetadata = {
    format: 'nbt',
    formatLabel: 'Minecraft Structure NBT',
    version: getInt(root.value, 'DataVersion') ? 1 : 0,
    dataVersion: getInt(root.value, 'DataVersion'),
    width,
    height,
    length,
    entityCount: entitiesList?.value.length ?? 0,
    blockEntityCount,
    author: getString(root.value, 'author'),
    compression: root.compression,
    hasMultiplePalettes,
    notes,
  };

  return {
    fileName,
    fileSize,
    metadata,
    originalBytes,
    palette,
    blocks,
    airPaletteIndex,
  };
}

function parseLegacySchematic(
  root: NbtRoot,
  fileName: string,
  fileSize: number,
  originalBytes: Uint8Array
): ParsedSchematic {
  const width = getInt(root.value, 'Width');
  const height = getInt(root.value, 'Height');
  const length = getInt(root.value, 'Length');
  const rawBlocks = getByteArray(root.value, 'Blocks');
  const rawData = getByteArray(root.value, 'Data');
  const rawAddBlocks = getByteArray(root.value, 'AddBlocks');

  if (!width || !height || !length || width <= 0 || height <= 0 || length <= 0) {
    throw new Error(
      `Invalid legacy schematic dimensions: Width=${width}, Height=${height}, Length=${length}`
    );
  }
  if (!rawBlocks || !rawData) {
    throw new Error('Legacy .schematic file is missing "Blocks" or "Data" byte arrays.');
  }

  const total = width * height * length;
  if (total > 16_777_216) {
    throw new Error(
      `Legacy schematic dimensions ${width}×${height}×${length} exceed the 16M browser safety limit.`
    );
  }
  if (rawBlocks.length !== total || rawData.length !== total) {
    throw new Error(
      `Legacy schematic array length mismatch: expected ${total}, got Blocks=${rawBlocks.length}, Data=${rawData.length}`
    );
  }

  const palette: PaletteEntry[] = [];
  const legacyKeyToPid = new Map<number, number>();
  const blocks = new Uint32Array(total);

  for (let i = 0; i < total; i++) {
    let id = rawBlocks[i] & 0xff;
    if (rawAddBlocks) {
      const byteIdx = i >> 1;
      if (byteIdx < rawAddBlocks.length) {
        const addByte = rawAddBlocks[byteIdx] & 0xff;
        const nibble = (i & 1) === 0 ? addByte & 0x0f : (addByte >> 4) & 0x0f;
        id |= nibble << 8;
      }
    }
    const data = rawData[i] & 0x0f;
    const key = (id << 4) | data;
    let pid = legacyKeyToPid.get(key);
    if (pid === undefined) {
      const modernId = legacyToModernId(id, data);
      pid = palette.length;
      legacyKeyToPid.set(key, pid);
      palette.push(createPaletteEntry(modernId, {}, { id, data }));
    }
    blocks[i] = pid;
  }

  const airPaletteIndex = ensureAirIndex(palette);
  const entitiesTag = getList(root.value, 'Entities');
  const tileEntitiesTag = getList(root.value, 'TileEntities');
  const weOffsetX = getInt(root.value, 'WEOffsetX');
  const weOffsetY = getInt(root.value, 'WEOffsetY');
  const weOffsetZ = getInt(root.value, 'WEOffsetZ');
  const offset: [number, number, number] | undefined =
    weOffsetX !== undefined && weOffsetY !== undefined && weOffsetZ !== undefined
      ? [weOffsetX, weOffsetY, weOffsetZ]
      : undefined;

  const metadata: SchematicMetadata = {
    format: 'schematic',
    formatLabel: 'Legacy MCEdit Schematic',
    version: 1,
    width,
    height,
    length,
    offset,
    materials: getString(root.value, 'Materials') ?? 'Alpha',
    entityCount: entitiesTag?.value.length ?? 0,
    blockEntityCount: tileEntitiesTag?.value.length ?? 0,
    compression: root.compression,
    notes: [
      'Legacy numeric IDs mapped to modern Minecraft names for analysis. Original numeric IDs & metadata remain preserved for untouched blocks on export.',
    ],
  };

  return {
    fileName,
    fileSize,
    metadata,
    originalBytes,
    palette,
    blocks,
    airPaletteIndex,
  };
}

export function detectSchematicFormat(root: NbtRoot, fileName: string): SchematicFormat {
  const lower = fileName.toLowerCase();
  const rootVal = root.value;

  // Sponge v3
  const innerSchem = getCompound(rootVal, 'Schematic');
  if (innerSchem && getCompound(innerSchem, 'Blocks')) {
    return 'schem';
  }
  // Sponge v1/v2
  if (getCompound(rootVal, 'Palette') && getByteArray(rootVal, 'BlockData')) {
    return 'schem';
  }
  // Structure NBT
  if (
    getList(rootVal, 'size') &&
    (getList(rootVal, 'palette') || getList(rootVal, 'palettes'))
  ) {
    return 'nbt';
  }
  // Legacy MCEdit .schematic
  if (getByteArray(rootVal, 'Blocks') && getByteArray(rootVal, 'Data')) {
    return 'schematic';
  }

  // Fallback by extension with helpful error later
  if (lower.endsWith('.schem')) return 'schem';
  if (lower.endsWith('.nbt')) return 'nbt';
  if (lower.endsWith('.schematic')) return 'schematic';

  throw new Error(
    `Unsupported NBT structure in "${fileName}". Expected Sponge (.schem), Structure (.nbt), or Legacy MCEdit (.schematic).`
  );
}

export function parseSchematicFile(
  rawBytes: Uint8Array,
  fileName: string
): ParsedSchematic {
  if (!rawBytes || rawBytes.byteLength === 0) {
    throw new Error('The selected file is empty.');
  }
  const root = parseNbt(rawBytes);
  const format = detectSchematicFormat(root, fileName);

  // Copy bytes so caller owns an immutable snapshot
  const originalBytes = new Uint8Array(rawBytes);

  if (format === 'schem') {
    return parseSpongeSchem(root, fileName, rawBytes.byteLength, originalBytes);
  }
  if (format === 'nbt') {
    return parseStructureNbt(root, fileName, rawBytes.byteLength, originalBytes);
  }
  return parseLegacySchematic(root, fileName, rawBytes.byteLength, originalBytes);
}

/**
 * Remove block entities positioned at coordinates that were converted to air.
 */
function pruneAirBlockEntities(
  listTag: { itemType: TagType; value: NbtTag[] } | undefined,
  blocks: Uint32Array,
  palette: PaletteEntry[],
  width: number,
  length: number,
  isLegacy: boolean
): number {
  if (!listTag || listTag.value.length === 0) return 0;
  let removed = 0;
  const kept: NbtTag[] = [];
  for (const entry of listTag.value) {
    if (entry.type !== TagType.Compound) {
      kept.push(entry);
      continue;
    }
    let x: number | undefined;
    let y: number | undefined;
    let z: number | undefined;
    if (isLegacy) {
      x = getInt(entry, 'x');
      y = getInt(entry, 'y');
      z = getInt(entry, 'z');
    } else {
      const pos = getIntArray(entry, 'Pos');
      if (pos && pos.length === 3) {
        x = pos[0];
        y = pos[1];
        z = pos[2];
      }
    }
    if (
      x !== undefined &&
      y !== undefined &&
      z !== undefined &&
      x >= 0 &&
      x < width &&
      y >= 0 &&
      z >= 0 &&
      z < length
    ) {
      const idx = voxelIndex(x, y, z, width, length);
      if (idx < blocks.length && isAirBlock(palette[blocks[idx]]?.blockId ?? 'minecraft:air')) {
        removed++;
        continue;
      }
    }
    kept.push(entry);
  }
  listTag.value = kept;
  return removed;
}

export interface ExportResult {
  bytes: Uint8Array;
  format: SchematicFormat;
  fileName: string;
  warnings: string[];
  validated: boolean;
  validationSummary: {
    width: number;
    height: number;
    length: number;
    nonAirBlocks: number;
    uniqueBlocks: number;
    blockEntitiesRemoved: number;
  };
}

/**
 * Losslessly apply the current edited voxel grid & palette back onto the original NBT tree,
 * serialize in the exact original format, and re-parse the output to validate integrity.
 */
export function exportModifiedSchematic(
  originalBytes: Uint8Array,
  originalFileName: string,
  currentBlocks: Uint32Array,
  currentPalette: PaletteEntry[],
  originalBlocks: Uint32Array
): ExportResult {
  const root = parseNbt(originalBytes);
  const format = detectSchematicFormat(root, originalFileName);
  const warnings: string[] = [];
  let blockEntitiesRemoved = 0;

  // Determine which palette indices are actually referenced
  const usedPids = new Set<number>();
  for (let i = 0; i < currentBlocks.length; i++) {
    usedPids.add(currentBlocks[i]);
  }

  let width = 0;
  let height = 0;
  let length = 0;

  if (format === 'schem') {
    const innerV3 = getCompound(root.value, 'Schematic');
    const container = innerV3 ?? root.value;
    const version = getInt(container, 'Version') ?? (innerV3 ? 3 : 2);
    width = getInt(container, 'Width')!;
    height = getInt(container, 'Height')!;
    length = getInt(container, 'Length')!;

    // Rebuild palette preserving original IDs for untouched entries where present
    const blocksComp = version >= 3 ? getCompound(container, 'Blocks')! : container;
    const paletteKey = version >= 3 ? 'Palette' : 'Palette';
    const dataKey = version >= 3 ? 'Data' : 'BlockData';
    const oldPalette = getCompound(blocksComp, paletteKey);

    const newPaletteMap = new Map<string, NbtTag>();
    const pidToExportId = new Map<number, number>();

    // Preserve existing palette string -> id mappings for any still-used state
    const takenIds = new Set<number>();
    if (oldPalette) {
      for (const [, v] of oldPalette.value.entries()) {
        if (v.type === TagType.Int) {
          takenIds.add(v.value);
        }
      }
    }

    let nextFreeId = 0;
    const allocId = () => {
      while (takenIds.has(nextFreeId)) nextFreeId++;
      takenIds.add(nextFreeId);
      return nextFreeId++;
    };

    // Map each used palette entry to its Sponge palette ID
    const usedList = Array.from(usedPids).sort((a, b) => a - b);
    for (const pid of usedList) {
      const entry = currentPalette[pid];
      const stateStr = entry.stateString;
      const existingTag = oldPalette?.value.get(stateStr);
      let exportId: number;
      if (newPaletteMap.has(stateStr)) {
        exportId = (newPaletteMap.get(stateStr) as { value: number }).value;
      } else if (existingTag && existingTag.type === TagType.Int) {
        exportId = existingTag.value;
        newPaletteMap.set(stateStr, nbt.int(exportId));
      } else {
        exportId = allocId();
        newPaletteMap.set(stateStr, nbt.int(exportId));
      }
      pidToExportId.set(pid, exportId);
    }

    // Re-encode VarInt BlockData
    const exportIndices = new Uint32Array(currentBlocks.length);
    for (let i = 0; i < currentBlocks.length; i++) {
      exportIndices[i] = pidToExportId.get(currentBlocks[i]) ?? 0;
    }

    blocksComp.value.set(paletteKey, { type: TagType.Compound, value: newPaletteMap });
    if (version < 3) {
      // Sponge v1/v2 PaletteMax should be maxId + 1 (or count)
      let maxAssigned = -1;
      for (const tag of newPaletteMap.values()) {
        if (tag.type === TagType.Int && tag.value > maxAssigned) maxAssigned = tag.value;
      }
      container.value.set('PaletteMax', nbt.int(maxAssigned + 1));
    }
    blocksComp.value.set(dataKey, nbt.byteArray(writeVarIntArray(exportIndices)));

    const beList =
      getList(blocksComp, 'BlockEntities') ?? getList(blocksComp, 'TileEntities');
    blockEntitiesRemoved = pruneAirBlockEntities(
      beList,
      currentBlocks,
      currentPalette,
      width,
      length,
      false
    );
  } else if (format === 'nbt') {
    const sizeList = getList(root.value, 'size')!;
    width = (sizeList.value[0] as { value: number }).value;
    height = (sizeList.value[1] as { value: number }).value;
    length = (sizeList.value[2] as { value: number }).value;

    const paletteKey = root.value.value.has('palette') ? 'palette' : 'palettes';
    const existingPaletteTags =
      paletteKey === 'palette' ? getList(root.value, 'palette')!.value : (getList(root.value, 'palettes')!.value[0] as { value: NbtTag[] }).value;

    const newPaletteTags: NbtTag[] = existingPaletteTags.map((t) => t);
    const stateToExportIdx = new Map<string, number>();

    // Index existing palette tags by canonical state string
    existingPaletteTags.forEach((tag, idx) => {
      if (tag.type !== TagType.Compound) return;
      const name = getString(tag, 'Name') ?? 'minecraft:air';
      const propsComp = getCompound(tag, 'Properties');
      const props: Record<string, string> = {};
      if (propsComp) {
        for (const [k, v] of propsComp.value.entries()) {
          if (v.type === TagType.String) props[k] = v.value;
        }
      }
      const canonical = createPaletteEntry(name, props).stateString;
      if (!stateToExportIdx.has(canonical)) stateToExportIdx.set(canonical, idx);
    });

    const getOrAddState = (entry: PaletteEntry): number => {
      const existing = stateToExportIdx.get(entry.stateString);
      if (existing !== undefined) return existing;
      const compEntries: [string, NbtTag][] = [['Name', nbt.string(entry.blockId)]];
      const propKeys = Object.keys(entry.properties).sort();
      if (propKeys.length > 0) {
        compEntries.push([
          'Properties',
          nbt.compound(propKeys.map((k) => [k, nbt.string(entry.properties[k])])),
        ]);
      }
      const idx = newPaletteTags.length;
      newPaletteTags.push(nbt.compound(compEntries));
      stateToExportIdx.set(entry.stateString, idx);
      return idx;
    };

    // Preserve original block entries (including their exact `nbt` payloads) wherever unchanged
    const oldBlocksList = getList(root.value, 'blocks');
    const existingBlockMap = new Map<number, NbtCompound>();
    if (oldBlocksList) {
      for (const bTag of oldBlocksList.value) {
        if (bTag.type !== TagType.Compound) continue;
        const pos = getList(bTag, 'pos');
        if (!pos || pos.value.length !== 3) continue;
        const x = (pos.value[0] as { value: number }).value;
        const y = (pos.value[1] as { value: number }).value;
        const z = (pos.value[2] as { value: number }).value;
        if (x < 0 || x >= width || y < 0 || y >= height || z < 0 || z >= length) continue;
        existingBlockMap.set(voxelIndex(x, y, z, width, length), bTag);
      }
    }

    const newBlocks: NbtTag[] = [];
    for (let i = 0; i < currentBlocks.length; i++) {
      const pid = currentBlocks[i];
      const origPid = originalBlocks[i];
      const entry = currentPalette[pid];
      const origBlockTag = existingBlockMap.get(i);

      if (origBlockTag && pid === origPid) {
        // Untouched block: keep verbatim (including any block entity nbt)
        newBlocks.push(origBlockTag);
      } else if (origBlockTag && pid !== origPid) {
        // Modified block that already existed in blocks list
        const exportStateIdx = getOrAddState(entry);
        const cloned = nbt.compound(origBlockTag.value.entries());
        cloned.value.set('state', nbt.int(exportStateIdx));
        if (isAirBlock(entry.blockId) && cloned.value.has('nbt')) {
          cloned.value.delete('nbt');
          blockEntitiesRemoved++;
        }
        newBlocks.push(cloned);
      } else if (!isAirBlock(entry.blockId)) {
        // Previously implicit air now filled with a non-air block
        const [x, y, z] = decodeCoords(i, width, length);
        const exportStateIdx = getOrAddState(entry);
        newBlocks.push(
          nbt.compound([
            ['pos', nbt.list(TagType.Int, [nbt.int(x), nbt.int(y), nbt.int(z)])],
            ['state', nbt.int(exportStateIdx)],
          ])
        );
      }
    }

    if (paletteKey === 'palette') {
      root.value.value.set('palette', nbt.list(TagType.Compound, newPaletteTags));
    } else {
      const mp = getList(root.value, 'palettes')!;
      mp.value[0] = nbt.list(TagType.Compound, newPaletteTags);
      warnings.push('Multiple variant palettes detected; primary variant palette was updated.');
    }
    root.value.value.set('blocks', nbt.list(TagType.Compound, newBlocks));
  } else {
    // Legacy MCEdit .schematic
    width = getInt(root.value, 'Width')!;
    height = getInt(root.value, 'Height')!;
    length = getInt(root.value, 'Length')!;
    const rawBlocks = getByteArray(root.value, 'Blocks')!;
    const rawData = getByteArray(root.value, 'Data')!;
    let rawAddBlocks = getByteArray(root.value, 'AddBlocks');

    const newBlocks = new Int8Array(rawBlocks);
    const newData = new Int8Array(rawData);
    let needsAddBlocks = Boolean(rawAddBlocks);
    const unmappedSet = new Set<string>();

    for (let i = 0; i < currentBlocks.length; i++) {
      if (currentBlocks[i] === originalBlocks[i]) continue; // Keep untouched bytes verbatim!
      const entry = currentPalette[currentBlocks[i]];
      const legacy =
        entry.legacyId !== undefined && entry.legacyData !== undefined
          ? { id: entry.legacyId, data: entry.legacyData }
          : modernToLegacyId(entry.blockId);

      if (!legacy) {
        unmappedSet.add(entry.blockId);
        // Safe fallback: leave original block intact and warn rather than corrupting file
        continue;
      }

      newBlocks[i] = (legacy.id & 0xff) << 24 >> 24;
      newData[i] = legacy.data & 0x0f;

      if (legacy.id > 255) {
        needsAddBlocks = true;
      }
      if (needsAddBlocks) {
        if (!rawAddBlocks) {
          rawAddBlocks = new Int8Array(Math.ceil(currentBlocks.length / 2));
        }
        const byteIdx = i >> 1;
        const cur = rawAddBlocks[byteIdx] & 0xff;
        const high = (legacy.id >> 8) & 0x0f;
        rawAddBlocks[byteIdx] =
          (i & 1) === 0 ? ((cur & 0xf0) | high) : ((cur & 0x0f) | (high << 4));
      }
    }

    if (unmappedSet.size > 0) {
      throw new Error(
        `Cannot export modern-only block(s) to legacy .schematic format: ${Array.from(unmappedSet).join(', ')}. Use a legacy-compatible block ID (e.g., minecraft:white_wool, minecraft:stone).`
      );
    }

    root.value.value.set('Blocks', nbt.byteArray(newBlocks));
    root.value.value.set('Data', nbt.byteArray(newData));
    if (needsAddBlocks && rawAddBlocks) {
      root.value.value.set('AddBlocks', nbt.byteArray(rawAddBlocks));
    }

    const teList = getList(root.value, 'TileEntities');
    blockEntitiesRemoved = pruneAirBlockEntities(
      teList,
      currentBlocks,
      currentPalette,
      width,
      length,
      true
    );
  }

  // Serialize in original compression format
  const outputBytes = serializeNbt(root, root.compression);

  // CRITICAL: Re-parse and validate the serialized output before claiming success!
  const reParsed = parseSchematicFile(outputBytes, originalFileName);
  if (
    reParsed.metadata.width !== width ||
    reParsed.metadata.height !== height ||
    reParsed.metadata.length !== length
  ) {
    throw new Error('Export validation failed: output dimensions do not match original schematic.');
  }

  // Count non-air and unique block IDs in the validated output
  let nonAirBlocks = 0;
  const uniqueIds = new Set<string>();
  for (let i = 0; i < reParsed.blocks.length; i++) {
    const id = normalizeBlockId(reParsed.palette[reParsed.blocks[i]].blockId);
    if (!isAirBlock(id)) {
      nonAirBlocks++;
      uniqueIds.add(id);
    }
  }

  const baseName = originalFileName.replace(/\.(schem|nbt|schematic)$/i, '');
  const ext = originalFileName.match(/\.(schem|nbt|schematic)$/i)?.[0] ?? `.${format}`;
  const outName = `${baseName}_edited${ext}`;

  return {
    bytes: outputBytes,
    format,
    fileName: outName,
    warnings,
    validated: true,
    validationSummary: {
      width: reParsed.metadata.width,
      height: reParsed.metadata.height,
      length: reParsed.metadata.length,
      nonAirBlocks,
      uniqueBlocks: uniqueIds.size,
      blockEntitiesRemoved,
    },
  };
}
