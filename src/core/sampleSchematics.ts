/**
 * Real binary schematic encoders for built-in test/demo samples.
 * Every sample is serialized to genuine gzipped NBT bytes (.schem / .nbt / .schematic)
 * and parsed through the exact same Web Worker pipeline as user-uploaded files.
 */
import { nbt, serializeNbt, TagType, type NbtTag } from './nbt';
import { voxelIndex } from './schematicParser';
import { modernToLegacyId } from './legacyBlockMap';

interface VoxelBuild {
  width: number;
  height: number;
  length: number;
  data: Map<number, string>;
  set: (x: number, y: number, z: number, state: string) => void;
  fill: (
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    state: string
  ) => void;
}

function createBuilder(width: number, height: number, length: number): VoxelBuild {
  const data = new Map<number, string>();
  const set = (x: number, y: number, z: number, state: string) => {
    if (x < 0 || x >= width || y < 0 || y >= height || z < 0 || z >= length) return;
    const idx = voxelIndex(x, y, z, width, length);
    if (state === 'minecraft:air') data.delete(idx);
    else data.set(idx, state);
  };
  const fill = (
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    state: string
  ) => {
    for (let y = y1; y <= y2; y++) {
      for (let z = z1; z <= z2; z++) {
        for (let x = x1; x <= x2; x++) {
          set(x, y, z, state);
        }
      }
    }
  };
  return { width, height, length, data, set, fill };
}

function encodeSpongeV2(
  b: VoxelBuild,
  name: string,
  blockEntities: NbtTag[] = [],
  entities: NbtTag[] = []
): Uint8Array {
  const paletteMap = new Map<string, number>();
  paletteMap.set('minecraft:air', 0);
  const total = b.width * b.height * b.length;
  const indices = new Uint32Array(total);

  for (const [idx, state] of b.data.entries()) {
    let pid = paletteMap.get(state);
    if (pid === undefined) {
      pid = paletteMap.size;
      paletteMap.set(state, pid);
    }
    indices[idx] = pid;
  }

  const varintBytes: number[] = [];
  for (let i = 0; i < total; i++) {
    let v = indices[i];
    while ((v & ~0x7f) !== 0) {
      varintBytes.push((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    varintBytes.push(v & 0x7f);
  }
  const blockData = new Int8Array(varintBytes.length);
  for (let i = 0; i < varintBytes.length; i++) {
    blockData[i] = (varintBytes[i] << 24) >> 24;
  }

  const palEntries: [string, NbtTag][] = [];
  for (const [state, pid] of paletteMap.entries()) {
    palEntries.push([state, nbt.int(pid)]);
  }

  const root = nbt.compound([
    ['Version', nbt.int(2)],
    ['DataVersion', nbt.int(3700)],
    ['Width', nbt.short(b.width)],
    ['Height', nbt.short(b.height)],
    ['Length', nbt.short(b.length)],
    ['Offset', nbt.intArray(new Int32Array([0, 0, 0]))],
    [
      'Metadata',
      nbt.compound([
        ['Name', nbt.string(name)],
        ['Author', nbt.string('SchemCraft Samples')],
      ]),
    ],
    ['PaletteMax', nbt.int(paletteMap.size)],
    ['Palette', nbt.compound(palEntries)],
    ['BlockData', nbt.byteArray(blockData)],
    ['BlockEntities', nbt.list(TagType.Compound, blockEntities)],
    ['Entities', nbt.list(TagType.Compound, entities)],
  ]);

  return serializeNbt({ name: 'Schematic', value: root, compression: 'gzip' }, 'gzip');
}

function encodeStructureNbt(b: VoxelBuild, author: string): Uint8Array {
  const paletteList: NbtTag[] = [];
  const paletteIndex = new Map<string, number>();

  const getPid = (stateStr: string): number => {
    const existing = paletteIndex.get(stateStr);
    if (existing !== undefined) return existing;
    const bracket = stateStr.indexOf('[');
    const id = bracket === -1 ? stateStr : stateStr.slice(0, bracket);
    const propsEntries: [string, NbtTag][] = [];
    if (bracket !== -1) {
      const inner = stateStr.slice(bracket + 1, stateStr.lastIndexOf(']'));
      for (const pair of inner.split(',')) {
        const [k, v] = pair.split('=');
        if (k && v) propsEntries.push([k.trim(), nbt.string(v.trim())]);
      }
    }
    const comp = nbt.compound(
      propsEntries.length > 0
        ? [
            ['Name', nbt.string(id)],
            ['Properties', nbt.compound(propsEntries)],
          ]
        : [['Name', nbt.string(id)]]
    );
    const pid = paletteList.length;
    paletteList.push(comp);
    paletteIndex.set(stateStr, pid);
    return pid;
  };

  getPid('minecraft:air');
  const blocksList: NbtTag[] = [];
  const layer = b.width * b.length;

  for (const [idx, stateStr] of b.data.entries()) {
    const y = Math.floor(idx / layer);
    const rem = idx - y * layer;
    const z = Math.floor(rem / b.width);
    const x = rem - z * b.width;
    blocksList.push(
      nbt.compound([
        ['pos', nbt.list(TagType.Int, [nbt.int(x), nbt.int(y), nbt.int(z)])],
        ['state', nbt.int(getPid(stateStr))],
      ])
    );
  }

  const root = nbt.compound([
    ['DataVersion', nbt.int(3700)],
    ['author', nbt.string(author)],
    ['size', nbt.list(TagType.Int, [nbt.int(b.width), nbt.int(b.height), nbt.int(b.length)])],
    ['palette', nbt.list(TagType.Compound, paletteList)],
    ['blocks', nbt.list(TagType.Compound, blocksList)],
    ['entities', nbt.list(TagType.Compound, [])],
  ]);

  return serializeNbt({ name: '', value: root, compression: 'gzip' }, 'gzip');
}

function encodeLegacySchematic(b: VoxelBuild): Uint8Array {
  const total = b.width * b.height * b.length;
  const blocksArr = new Int8Array(total);
  const dataArr = new Int8Array(total);

  for (const [idx, stateStr] of b.data.entries()) {
    const baseId = stateStr.split('[')[0];
    const mapped = modernToLegacyId(baseId);
    if (!mapped) continue;
    blocksArr[idx] = (mapped.id & 0xff) << 24 >> 24;
    dataArr[idx] = mapped.data & 0x0f;
  }

  const root = nbt.compound([
    ['Width', nbt.short(b.width)],
    ['Height', nbt.short(b.height)],
    ['Length', nbt.short(b.length)],
    ['Materials', nbt.string('Alpha')],
    ['WEOffsetX', nbt.int(0)],
    ['WEOffsetY', nbt.int(0)],
    ['WEOffsetZ', nbt.int(0)],
    ['Blocks', nbt.byteArray(blocksArr)],
    ['Data', nbt.byteArray(dataArr)],
    ['Entities', nbt.list(TagType.Compound, [])],
    ['TileEntities', nbt.list(TagType.Compound, [])],
  ]);

  return serializeNbt({ name: 'Schematic', value: root, compression: 'gzip' }, 'gzip');
}

/** Sample 1: Frost Citadel Watchtower (.schem v2) — features Obsidian base, Snow roof, Stairs, Glass, Lanterns, Chest BE */
export function buildWatchtowerSchem(): { fileName: string; bytes: Uint8Array } {
  const b = createBuilder(15, 19, 15);

  // Grass & dirt courtyard
  b.fill(0, 0, 0, 14, 0, 14, 'minecraft:dirt');
  b.fill(0, 1, 0, 14, 1, 14, 'minecraft:grass_block');
  // Cobblestone path
  b.fill(6, 1, 0, 8, 1, 4, 'minecraft:cobblestone');

  // Heavy Obsidian foundation pad (great for testing Remove Only Obsidian!)
  b.fill(3, 1, 3, 11, 1, 11, 'minecraft:obsidian');
  b.fill(3, 2, 3, 11, 2, 3, 'minecraft:obsidian');
  b.fill(3, 2, 11, 11, 2, 11, 'minecraft:obsidian');
  b.fill(3, 2, 3, 3, 2, 11, 'minecraft:obsidian');
  b.fill(11, 2, 3, 11, 2, 11, 'minecraft:obsidian');

  // Tower hollow stone brick walls (y = 3..12)
  for (let y = 3; y <= 12; y++) {
    b.fill(4, y, 4, 10, y, 4, 'minecraft:stone_bricks');
    b.fill(4, y, 10, 10, y, 10, 'minecraft:stone_bricks');
    b.fill(4, y, 4, 4, y, 10, 'minecraft:stone_bricks');
    b.fill(10, y, 4, 10, y, 10, 'minecraft:stone_bricks');
    // Corner spruce log pillars
    b.set(4, y, 4, 'minecraft:spruce_log[axis=y]');
    b.set(10, y, 4, 'minecraft:spruce_log[axis=y]');
    b.set(4, y, 10, 'minecraft:spruce_log[axis=y]');
    b.set(10, y, 10, 'minecraft:spruce_log[axis=y]');
  }

  // Mossy accents near bottom
  b.set(5, 3, 4, 'minecraft:mossy_stone_bricks');
  b.set(9, 3, 4, 'minecraft:mossy_stone_bricks');
  b.set(4, 3, 6, 'minecraft:mossy_stone_bricks');
  b.set(10, 4, 8, 'minecraft:mossy_stone_bricks');

  // Doorway cutout
  b.fill(6, 2, 3, 8, 4, 4, 'minecraft:air');
  b.set(7, 2, 4, 'minecraft:oak_planks');
  b.set(6, 5, 4, 'minecraft:oak_stairs[facing=east,half=top]');
  b.set(8, 5, 4, 'minecraft:oak_stairs[facing=west,half=top]');

  // Interior floors & chest + glowstone lamps
  b.fill(5, 2, 5, 9, 2, 9, 'minecraft:oak_planks');
  b.fill(5, 7, 5, 9, 7, 9, 'minecraft:spruce_planks');
  b.set(5, 3, 9, 'minecraft:chest[facing=south]');
  b.set(9, 3, 9, 'minecraft:crafting_table');
  b.set(7, 6, 7, 'minecraft:glowstone');
  b.set(7, 11, 7, 'minecraft:sea_lantern');

  // Cyan stained glass windows
  for (let y = 5; y <= 6; y++) {
    b.set(7, y, 4, 'minecraft:cyan_stained_glass');
    b.set(7, y, 10, 'minecraft:cyan_stained_glass');
    b.set(4, y, 7, 'minecraft:glass');
    b.set(10, y, 7, 'minecraft:glass');
  }
  for (let y = 9; y <= 10; y++) {
    b.fill(6, y, 4, 8, y, 4, 'minecraft:light_blue_stained_glass');
    b.fill(6, y, 10, 8, y, 10, 'minecraft:light_blue_stained_glass');
    b.fill(4, y, 6, 4, y, 8, 'minecraft:light_blue_stained_glass');
    b.fill(10, y, 6, 10, y, 8, 'minecraft:light_blue_stained_glass');
  }

  // Battlement overhang deck
  b.fill(3, 13, 3, 11, 13, 11, 'minecraft:stone_bricks');
  b.fill(5, 13, 5, 9, 13, 9, 'minecraft:oak_planks');
  // Snow blocks on turret roof (great for testing Snow Block -> White Wool!)
  for (let x = 3; x <= 11; x += 2) {
    b.set(x, 14, 3, 'minecraft:snow_block');
    b.set(x, 14, 11, 'minecraft:snow_block');
  }
  for (let z = 3; z <= 11; z += 2) {
    b.set(3, 14, z, 'minecraft:snow_block');
    b.set(11, 14, z, 'minecraft:snow_block');
  }

  // Pitched snow pyramid roof
  b.fill(4, 14, 4, 10, 14, 10, 'minecraft:snow_block');
  b.fill(5, 15, 5, 9, 15, 9, 'minecraft:snow_block');
  b.fill(6, 16, 6, 8, 16, 8, 'minecraft:snow_block');
  b.set(7, 17, 7, 'minecraft:diamond_block');
  b.set(7, 18, 7, 'minecraft:end_rod');

  // Courtyard decorative pine tree
  b.fill(1, 2, 12, 1, 5, 12, 'minecraft:spruce_log[axis=y]');
  b.fill(0, 4, 11, 2, 4, 13, 'minecraft:spruce_leaves[persistent=true]');
  b.fill(0, 5, 12, 2, 5, 12, 'minecraft:spruce_leaves[persistent=true]');
  b.set(1, 5, 11, 'minecraft:spruce_leaves[persistent=true]');
  b.set(1, 5, 13, 'minecraft:spruce_leaves[persistent=true]');
  b.set(1, 6, 12, 'minecraft:spruce_leaves[persistent=true]');

  // Torch accents
  b.set(5, 4, 3, 'minecraft:torch');
  b.set(9, 4, 3, 'minecraft:torch');
  b.set(3, 15, 3, 'minecraft:lantern');
  b.set(11, 15, 3, 'minecraft:lantern');
  b.set(3, 15, 11, 'minecraft:lantern');
  b.set(11, 15, 11, 'minecraft:lantern');

  // Small nether portal corner
  b.set(13, 2, 12, 'minecraft:netherrack');
  b.set(13, 2, 13, 'minecraft:magma_block');
  b.set(12, 2, 13, 'minecraft:emerald_block');
  b.set(13, 3, 12, 'minecraft:gold_block');

  const chestBE = nbt.compound([
    ['Id', nbt.string('minecraft:chest')],
    ['Pos', nbt.intArray(new Int32Array([5, 3, 9]))],
    ['Items', nbt.list(TagType.Compound, [])],
  ]);

  const armorStandEntity = nbt.compound([
    ['Id', nbt.string('minecraft:armor_stand')],
    ['Pos', nbt.list(TagType.Double, [nbt.double(7.5), nbt.double(2.0), nbt.double(7.5)])],
  ]);

  return {
    fileName: 'frost_citadel_watchtower.schem',
    bytes: encodeSpongeV2(b, 'Frost Citadel Watchtower', [chestBE], [armorStandEntity]),
  };
}

/** Sample 2: Modern Quartz Villa (.nbt Structure format) */
export function buildQuartzVillaNbt(): { fileName: string; bytes: Uint8Array } {
  const b = createBuilder(14, 9, 12);

  // Lawn & pool
  b.fill(0, 0, 0, 13, 0, 11, 'minecraft:grass_block');
  b.fill(8, 0, 7, 12, 0, 10, 'minecraft:water');
  b.fill(7, 0, 6, 13, 0, 6, 'minecraft:oak_planks');
  b.fill(7, 0, 11, 13, 0, 11, 'minecraft:oak_planks');
  b.fill(7, 0, 6, 7, 0, 11, 'minecraft:oak_planks');
  b.fill(13, 0, 6, 13, 0, 11, 'minecraft:oak_planks');

  // Quartz slab foundation
  b.fill(1, 0, 1, 9, 0, 6, 'minecraft:quartz_block');

  // Lower floor walls
  b.fill(1, 1, 1, 9, 3, 1, 'minecraft:white_concrete');
  b.fill(1, 1, 6, 9, 3, 6, 'minecraft:white_concrete');
  b.fill(1, 1, 1, 1, 3, 6, 'minecraft:white_concrete');
  b.fill(9, 1, 1, 9, 3, 6, 'minecraft:white_concrete');

  // Dark gray concrete frame accents
  b.fill(1, 1, 1, 1, 4, 1, 'minecraft:gray_concrete');
  b.fill(9, 1, 1, 9, 4, 1, 'minecraft:gray_concrete');
  b.fill(1, 1, 6, 1, 4, 6, 'minecraft:gray_concrete');
  b.fill(9, 1, 6, 9, 4, 6, 'minecraft:gray_concrete');

  // Panoramic glass front
  b.fill(2, 1, 6, 8, 3, 6, 'minecraft:light_blue_stained_glass');
  b.fill(2, 1, 1, 4, 3, 1, 'minecraft:glass');
  b.fill(2, 1, 2, 8, 3, 5, 'minecraft:air');
  // Entrance cutout
  b.fill(5, 1, 6, 6, 2, 6, 'minecraft:air');

  // Cantilevered upper deck
  b.fill(0, 4, 0, 10, 4, 7, 'minecraft:quartz_block');
  b.fill(2, 5, 1, 8, 7, 1, 'minecraft:snow_block');
  b.fill(2, 5, 5, 8, 7, 5, 'minecraft:snow_block');
  b.fill(2, 5, 1, 2, 7, 5, 'minecraft:snow_block');
  b.fill(8, 5, 1, 8, 7, 5, 'minecraft:snow_block');
  b.fill(3, 5, 5, 7, 6, 5, 'minecraft:cyan_stained_glass');
  b.fill(3, 5, 2, 7, 6, 4, 'minecraft:air');

  // Flat roof + overhang lights
  b.fill(1, 8, 0, 9, 8, 6, 'minecraft:smooth_quartz');
  b.set(2, 7, 6, 'minecraft:sea_lantern');
  b.set(8, 7, 6, 'minecraft:sea_lantern');
  b.set(5, 4, 3, 'minecraft:sea_lantern');

  // Hedges
  b.fill(1, 1, 9, 5, 1, 9, 'minecraft:oak_leaves[persistent=true]');
  b.set(1, 1, 10, 'minecraft:obsidian');
  b.set(2, 1, 10, 'minecraft:obsidian');
  b.set(1, 2, 10, 'minecraft:obsidian');

  // Glass railing along balcony
  b.fill(1, 5, 7, 9, 5, 7, 'minecraft:glass_pane');

  return {
    fileName: 'modern_quartz_villa.nbt',
    bytes: encodeStructureNbt(b, 'SchemCraft Samples'),
  };
}

/** Sample 3: Nether Portal Shrine (.schematic Legacy MCEdit Alpha format) */
export function buildPortalShrineLegacy(): { fileName: string; bytes: Uint8Array } {
  const b = createBuilder(11, 11, 11);

  // Base platform
  b.fill(0, 0, 0, 10, 0, 10, 'minecraft:stone_bricks');
  b.fill(1, 1, 1, 9, 1, 9, 'minecraft:cobblestone');
  b.fill(2, 1, 2, 8, 1, 8, 'minecraft:netherrack');

  // Obsidian portal arch (classic exact count!)
  b.fill(3, 1, 5, 7, 1, 5, 'minecraft:obsidian');
  b.fill(3, 6, 5, 7, 6, 5, 'minecraft:obsidian');
  b.fill(3, 2, 5, 3, 5, 5, 'minecraft:obsidian');
  b.fill(7, 2, 5, 7, 5, 5, 'minecraft:obsidian');
  b.fill(4, 2, 5, 6, 5, 5, 'minecraft:purple_stained_glass');

  // Pillar corners
  const corners = [
    [1, 1],
    [9, 1],
    [1, 9],
    [9, 9],
  ];
  for (const [cx, cz] of corners) {
    b.fill(cx, 2, cz, cx, 6, cz, 'minecraft:nether_bricks');
    b.set(cx, 7, cz, 'minecraft:glowstone');
    b.set(cx, 8, cz, 'minecraft:gold_block');
  }

  // Red wool runner & end stone accents
  b.fill(4, 1, 0, 6, 1, 4, 'minecraft:red_wool');
  b.fill(4, 1, 6, 6, 1, 10, 'minecraft:red_wool');
  b.set(2, 2, 5, 'minecraft:snow_block');
  b.set(8, 2, 5, 'minecraft:snow_block');
  b.set(2, 3, 5, 'minecraft:snow_block');
  b.set(8, 3, 5, 'minecraft:snow_block');
  b.fill(4, 9, 5, 6, 9, 5, 'minecraft:white_wool');
  b.set(5, 10, 5, 'minecraft:beacon');
  b.set(5, 2, 2, 'minecraft:emerald_block');
  b.set(5, 2, 8, 'minecraft:diamond_block');

  // Redstone accents
  b.set(3, 2, 2, 'minecraft:redstone_block');
  b.set(7, 2, 2, 'minecraft:redstone_block');
  b.set(3, 2, 8, 'minecraft:lapis_block');
  b.set(7, 2, 8, 'minecraft:lapis_block');

  return {
    fileName: 'nether_portal_shrine.schematic',
    bytes: encodeLegacySchematic(b),
  };
}

export interface SampleDefinition {
  id: string;
  title: string;
  format: string;
  description: string;
  build: () => { fileName: string; bytes: Uint8Array };
}

export const SAMPLE_SCHEMATICS: SampleDefinition[] = [
  {
    id: 'watchtower',
    title: 'Frost Citadel Watchtower',
    format: '.schem (v2)',
    description: '15×19×15 tower with Obsidian base, Snow roof, Cyan glass, Stairs & Chest BE',
    build: buildWatchtowerSchem,
  },
  {
    id: 'villa',
    title: 'Modern Quartz Villa',
    format: '.nbt (Structure)',
    description: '14×9×12 modern house with Quartz, Concrete, Pool, Snow walls & Glass',
    build: buildQuartzVillaNbt,
  },
  {
    id: 'shrine',
    title: 'Nether Portal Shrine',
    format: '.schematic (Legacy)',
    description: '11×11×11 classic shrine with Obsidian portal, Red wool & Nether bricks',
    build: buildPortalShrineLegacy,
  },
];
