/**
 * Accurate Minecraft block metadata catalog: colors, transparency, emissive flags,
 * shapes, and automatic material categorization across all 11 required categories.
 * Unknown blocks strictly fall back to "Other".
 */
import type { BlockMeta, BlockShape, MaterialCategory } from './types';
import { formatBlockDisplayName, normalizeBlockId } from './blockStates';

const COLOR_HEX: Record<string, string> = {
  white: '#f0f2f4',
  orange: '#ea7c22',
  magenta: '#c44bbd',
  light_blue: '#39b0de',
  yellow: '#f4d035',
  lime: '#73bf25',
  pink: '#f18ca9',
  gray: '#474f52',
  light_gray: '#9ea3a0',
  cyan: '#189396',
  purple: '#8733b8',
  blue: '#3641a6',
  brown: '#795130',
  green: '#577321',
  red: '#b22c27',
  black: '#202227',
};

const EXACT_COLORS: Record<string, string> = {
  air: '#000000',
  stone: '#7d7d7d',
  granite: '#9a6b54',
  polished_granite: '#a4745c',
  diorite: '#c4c4c4',
  polished_diorite: '#d2d2d2',
  andesite: '#898a8a',
  polished_andesite: '#949595',
  cobblestone: '#727272',
  mossy_cobblestone: '#637658',
  deepslate: '#4d4d51',
  cobbled_deepslate: '#47474b',
  polished_deepslate: '#424247',
  deepslate_bricks: '#46464a',
  deepslate_tiles: '#37373a',
  stone_bricks: '#7a7a7a',
  mossy_stone_bricks: '#69785e',
  cracked_stone_bricks: '#6f6f6f',
  chiseled_stone_bricks: '#747474',
  bedrock: '#3a3a3d',
  dirt: '#866043',
  coarse_dirt: '#77553b',
  rooted_dirt: '#8c6548',
  podzol: '#6b4d2e',
  grass_block: '#5d9b3b',
  mycelium: '#6e5c6b',
  dirt_path: '#947941',
  farmland: '#6b4528',
  sand: '#dfd49b',
  red_sand: '#bf6721',
  sandstone: '#d8cb8d',
  chiseled_sandstone: '#d6c889',
  cut_sandstone: '#dcd095',
  smooth_sandstone: '#dfd397',
  red_sandstone: '#b8621d',
  chiseled_red_sandstone: '#b55e1b',
  cut_red_sandstone: '#be6721',
  gravel: '#85807d',
  clay: '#9ea5b3',
  bricks: '#9c5a47',
  mud: '#3c383d',
  packed_mud: '#8e6d53',
  mud_bricks: '#89664d',
  obsidian: '#1b142c',
  crying_obsidian: '#33175a',
  snow_block: '#f3f7fa',
  snow: '#f1f5f9',
  powder_snow: '#e6eff5',
  ice: '#92bcf5',
  packed_ice: '#7ca7ea',
  blue_ice: '#6ea1f4',
  frosted_ice: '#9dc6f7',
  water: '#2f6ee0',
  lava: '#eb6512',
  // Woods
  oak_planks: '#a8824e',
  spruce_planks: '#725430',
  birch_planks: '#c9b87d',
  jungle_planks: '#a87853',
  acacia_planks: '#b15c34',
  dark_oak_planks: '#4a3119',
  mangrove_planks: '#793632',
  cherry_planks: '#e1b1ac',
  bamboo_planks: '#c8b353',
  crimson_planks: '#69324a',
  warped_planks: '#2c6f6d',
  oak_log: '#6d5434',
  spruce_log: '#3e2915',
  birch_log: '#d9d5cc',
  jungle_log: '#57431f',
  acacia_log: '#676056',
  dark_oak_log: '#362717',
  mangrove_log: '#524034',
  cherry_log: '#3d2a30',
  stripped_oak_log: '#b18f58',
  stripped_spruce_log: '#725232',
  stripped_birch_log: '#c4b176',
  // Leaves / plants
  oak_leaves: '#3e7b27',
  spruce_leaves: '#2f5a38',
  birch_leaves: '#5e8839',
  jungle_leaves: '#3a7a1f',
  acacia_leaves: '#557d28',
  dark_oak_leaves: '#336222',
  azalea_leaves: '#4c7b2c',
  cherry_leaves: '#eda6c0',
  mangrove_leaves: '#4b7a27',
  moss_block: '#597430',
  short_grass: '#518733',
  tall_grass: '#518733',
  fern: '#477c2c',
  vine: '#3d6d24',
  cactus: '#528031',
  sugar_cane: '#87b255',
  lily_pad: '#208030',
  pumpkin: '#d27c1c',
  carved_pumpkin: '#c97118',
  jack_o_lantern: '#e59a29',
  melon: '#7a9e2b',
  hay_block: '#c7a428',
  // Ores & minerals
  coal_ore: '#616161',
  deepslate_coal_ore: '#3d3d40',
  iron_ore: '#93857a',
  deepslate_iron_ore: '#675c55',
  copper_ore: '#7e7d71',
  deepslate_copper_ore: '#5b564d',
  gold_ore: '#9b9167',
  deepslate_gold_ore: '#6c6344',
  redstone_ore: '#8e6262',
  deepslate_redstone_ore: '#634141',
  emerald_ore: '#6d9478',
  deepslate_emerald_ore: '#486652',
  lapis_ore: '#617195',
  deepslate_lapis_ore: '#414c69',
  diamond_ore: '#6b9a9c',
  deepslate_diamond_ore: '#496d70',
  coal_block: '#1b1b1d',
  iron_block: '#d8d8d8',
  raw_iron_block: '#9f8268',
  copper_block: '#c46c4e',
  cut_copper: '#bf684b',
  gold_block: '#f5d042',
  raw_gold_block: '#e1ab33',
  diamond_block: '#5ce5e1',
  emerald_block: '#2ad065',
  lapis_block: '#234a9e',
  netherite_block: '#464143',
  amethyst_block: '#895ec4',
  quartz_block: '#ede9e2',
  smooth_quartz: '#f1ede7',
  chiseled_quartz_block: '#e8e3da',
  quartz_pillar: '#eae5dc',
  quartz_bricks: '#e7e2da',
  prismarine: '#619b97',
  prismarine_bricks: '#65a89d',
  dark_prismarine: '#345c53',
  sea_lantern: '#b2e3dc',
  // Nether
  netherrack: '#6e3434',
  nether_bricks: '#2f1a1e',
  red_nether_bricks: '#4c0f15',
  cracked_nether_bricks: '#2b161a',
  chiseled_nether_bricks: '#321c20',
  nether_brick_fence: '#2f1a1e',
  soul_sand: '#544033',
  soul_soil: '#4c3a2e',
  glowstone: '#f4c76b',
  magma_block: '#a64d1f',
  nether_wart_block: '#781014',
  warped_wart_block: '#1a7a78',
  nether_quartz_ore: '#7d4d48',
  nether_gold_ore: '#8c5331',
  ancient_debris: '#5f463c',
  basalt: '#4e4e54',
  polished_basalt: '#5c5c63',
  blackstone: '#2b262c',
  polished_blackstone: '#342e36',
  polished_blackstone_bricks: '#312b33',
  gilded_blackstone: '#483b2e',
  shroomlight: '#f19b47',
  crimson_stem: '#6c2944',
  warped_stem: '#2d6864',
  crimson_nylium: '#872427',
  warped_nylium: '#2d7a6f',
  // End
  end_stone: '#dbdca4',
  end_stone_bricks: '#e0e1ab',
  purpur_block: '#aa7aaa',
  purpur_pillar: '#b080b0',
  end_rod: '#f3ede6',
  end_portal_frame: '#597d70',
  chorus_plant: '#5c3c5c',
  chorus_flower: '#967296',
  dragon_egg: '#150d1e',
  // Redstone
  redstone_block: '#c21b0f',
  redstone_wire: '#b91a0d',
  redstone_torch: '#ea3b20',
  redstone_lamp: '#9d743f',
  piston: '#8c806c',
  sticky_piston: '#79a25e',
  piston_head: '#b8945f',
  observer: '#5e5e5e',
  dispenser: '#707070',
  dropper: '#737373',
  hopper: '#494b4d',
  repeater: '#a5a19f',
  comparator: '#a5a19f',
  lever: '#7d7569',
  note_block: '#6a4834',
  tnt: '#db402a',
  slime_block: '#73c667',
  honey_block: '#e7a42c',
  daylight_detector: '#8f7d65',
  target: '#d99e8f',
  // Glass
  glass: '#c8e9f2',
  tinted_glass: '#3b3243',
  glass_pane: '#c8e9f2',
  // Decoration / utility
  bookshelf: '#9b7245',
  crafting_table: '#a3713f',
  furnace: '#6e6e6e',
  blast_furnace: '#555557',
  smoker: '#5f564d',
  chest: '#a8742b',
  trapped_chest: '#a36e28',
  ender_chest: '#203b3e',
  barrel: '#8c6438',
  anvil: '#444447',
  enchanting_table: '#692a49',
  beacon: '#7be3df',
  lantern: '#e79e3e',
  soul_lantern: '#50d1e0',
  torch: '#f6d25a',
  iron_bars: '#8c8f92',
  chain: '#3a3f4a',
  bone_block: '#e3e0d3',
  sponge: '#c4bf48',
  wet_sponge: '#a4a03a',
  cobweb: '#e4e8ec',
  terracotta: '#985e44',
  flower_pot: '#7f4c3c',
  cauldron: '#444447',
  brewing_stand: '#8c806a',
  bed: '#b5322e',
  dandelion: '#f6d82b',
  poppy: '#d72924',
  blue_orchid: '#35a9db',
  allium: '#bd7be3',
  oxeye_daisy: '#e6e8dc',
  sunflower: '#f4c720',
  command_block: '#c78c5d',
  barrier: '#e63333',
  structure_block: '#5c4b66',
  calcite: '#e1dfd9',
  tuff: '#6e716a',
  dripstone_block: '#896c5a',
};

const EMISSIVE_IDS = new Set([
  'glowstone',
  'sea_lantern',
  'shroomlight',
  'lava',
  'torch',
  'wall_torch',
  'soul_torch',
  'soul_wall_torch',
  'redstone_torch',
  'redstone_wall_torch',
  'lantern',
  'soul_lantern',
  'jack_o_lantern',
  'beacon',
  'end_rod',
  'magma_block',
  'fire',
  'soul_fire',
  'crying_obsidian',
  'respawn_anchor',
  'ochre_froglight',
  'verdant_froglight',
  'pearlescent_froglight',
  'redstone_lamp',
]);

function detectColorFromId(shortId: string): string {
  if (EXACT_COLORS[shortId]) return EXACT_COLORS[shortId];

  // Try stripping shape suffixes
  const base = shortId
    .replace(
      /_(stairs|slab|wall|fence_gate|fence|door|trapdoor|button|pressure_plate|carpet|pane|wall_sign|sign|wall_banner|banner)$/,
      ''
    );
  if (EXACT_COLORS[base]) return EXACT_COLORS[base];
  if (EXACT_COLORS[`${base}_planks`]) return EXACT_COLORS[`${base}_planks`];
  if (EXACT_COLORS[`${base}_bricks`]) return EXACT_COLORS[`${base}_bricks`];
  if (shortId === 'stone_slab' || shortId === 'smooth_stone_slab') return EXACT_COLORS.stone;
  if (shortId === 'cobblestone_slab') return EXACT_COLORS.cobblestone;
  if (shortId === 'brick_slab' || shortId === 'brick_stairs') return EXACT_COLORS.bricks;
  if (shortId === 'stone_brick_slab' || shortId === 'stone_brick_stairs') return EXACT_COLORS.stone_bricks;
  if (shortId === 'nether_brick_slab' || shortId === 'nether_brick_stairs') return EXACT_COLORS.nether_bricks;
  if (shortId === 'quartz_slab' || shortId === 'quartz_stairs') return EXACT_COLORS.quartz_block;
  if (shortId === 'sandstone_slab' || shortId === 'sandstone_stairs') return EXACT_COLORS.sandstone;
  if (shortId === 'red_sandstone_slab' || shortId === 'red_sandstone_stairs') return EXACT_COLORS.red_sandstone;
  if (shortId === 'purpur_slab' || shortId === 'purpur_stairs') return EXACT_COLORS.purpur_block;

  // Check color prefix (sorted longest first so light_blue beats blue!)
  const colorNames = Object.keys(COLOR_HEX).sort((a, b) => b.length - a.length);
  for (const c of colorNames) {
    if (shortId.startsWith(`${c}_`)) {
      const hex = COLOR_HEX[c];
      if (shortId.includes('terracotta') && !shortId.includes('glazed')) {
        return tintColor(hex, 0.72, '#965c42', 0.38);
      }
      if (shortId.includes('concrete_powder')) {
        return tintColor(hex, 1.04, '#cfd3d8', 0.12);
      }
      return hex;
    }
  }

  // Deterministic pleasant fallback color based on hash (never blinding neon)
  let hash = 0;
  for (let i = 0; i < shortId.length; i++) {
    hash = (hash * 31 + shortId.charCodeAt(i)) >>> 0;
  }
  const hue = hash % 360;
  return hslToHex(hue, 28, 52);
}

function tintColor(hex: string, scale: number, mixHex: string, mixRatio: number): string {
  const r1 = parseInt(hex.slice(1, 3), 16) * scale;
  const g1 = parseInt(hex.slice(3, 5), 16) * scale;
  const b1 = parseInt(hex.slice(5, 7), 16) * scale;
  const r2 = parseInt(mixHex.slice(1, 3), 16);
  const g2 = parseInt(mixHex.slice(3, 5), 16);
  const b2 = parseInt(mixHex.slice(5, 7), 16);
  const r = Math.min(255, Math.max(0, Math.round(r1 * (1 - mixRatio) + r2 * mixRatio)));
  const g = Math.min(255, Math.max(0, Math.round(g1 * (1 - mixRatio) + g2 * mixRatio)));
  const b = Math.min(255, Math.max(0, Math.round(b1 * (1 - mixRatio) + b2 * mixRatio)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function hslToHex(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

function detectCategory(shortId: string): MaterialCategory {
  if (
    shortId === 'air' ||
    shortId === 'cave_air' ||
    shortId === 'void_air' ||
    shortId === 'legacy_'
  ) {
    return 'Other';
  }
  if (shortId.startsWith('legacy_')) return 'Other';

  // End Blocks
  if (
    shortId.includes('end_stone') ||
    shortId.includes('purpur') ||
    shortId === 'end_rod' ||
    shortId === 'end_portal' ||
    shortId === 'end_portal_frame' ||
    shortId.startsWith('chorus_') ||
    shortId === 'dragon_egg' ||
    shortId === 'dragon_head' ||
    shortId === 'shulker_box' ||
    shortId.endsWith('_shulker_box')
  ) {
    return 'End Blocks';
  }

  // Nether Blocks
  if (
    shortId.includes('nether') ||
    shortId.includes('blackstone') ||
    shortId.includes('basalt') ||
    shortId.includes('soul_') ||
    shortId === 'glowstone' ||
    shortId === 'magma_block' ||
    shortId === 'shroomlight' ||
    shortId === 'ancient_debris' ||
    shortId === 'crimson_stem' ||
    shortId === 'warped_stem' ||
    shortId === 'crimson_hyphae' ||
    shortId === 'warped_hyphae' ||
    shortId === 'crimson_nylium' ||
    shortId === 'warped_nylium' ||
    shortId === 'warped_wart_block' ||
    shortId === 'respawn_anchor' ||
    shortId === 'obsidian' ||
    shortId === 'crying_obsidian'
  ) {
    return 'Nether Blocks';
  }

  // Glass & Transparent Blocks
  if (
    shortId.includes('glass') ||
    shortId === 'ice' ||
    shortId === 'packed_ice' ||
    shortId === 'blue_ice' ||
    shortId === 'frosted_ice' ||
    shortId === 'water' ||
    shortId === 'slime_block' ||
    shortId === 'honey_block' ||
    shortId === 'iron_bars' ||
    shortId === 'cobweb'
  ) {
    return 'Glass & Transparent Blocks';
  }

  // Redstone Components
  if (
    shortId.includes('redstone') ||
    shortId === 'piston' ||
    shortId === 'sticky_piston' ||
    shortId === 'piston_head' ||
    shortId === 'observer' ||
    shortId === 'repeater' ||
    shortId === 'comparator' ||
    shortId === 'dispenser' ||
    shortId === 'dropper' ||
    shortId === 'hopper' ||
    shortId === 'lever' ||
    shortId.endsWith('_button') ||
    shortId.endsWith('_pressure_plate') ||
    shortId === 'daylight_detector' ||
    shortId === 'tripwire' ||
    shortId === 'tripwire_hook' ||
    shortId === 'target' ||
    shortId === 'note_block' ||
    shortId === 'tnt' ||
    shortId.endsWith('rail') ||
    shortId === 'sculk_sensor'
  ) {
    return 'Redstone Components';
  }

  // Ores & Minerals
  if (
    shortId.endsWith('_ore') ||
    shortId === 'coal_block' ||
    shortId === 'iron_block' ||
    shortId === 'raw_iron_block' ||
    shortId === 'gold_block' ||
    shortId === 'raw_gold_block' ||
    shortId === 'copper_block' ||
    shortId === 'cut_copper' ||
    shortId === 'diamond_block' ||
    shortId === 'emerald_block' ||
    shortId === 'lapis_block' ||
    shortId === 'amethyst_block' ||
    shortId === 'quartz_block' ||
    shortId === 'smooth_quartz' ||
    shortId === 'chiseled_quartz_block' ||
    shortId === 'quartz_pillar' ||
    shortId === 'quartz_bricks' ||
    shortId === 'quartz_slab' ||
    shortId === 'quartz_stairs' ||
    shortId === 'netherite_block' ||
    shortId === 'amethyst_cluster'
  ) {
    return 'Ores & Minerals';
  }

  // Wool & Colored Blocks
  if (
    shortId.endsWith('_wool') ||
    shortId.endsWith('_carpet') ||
    shortId.endsWith('_concrete') ||
    shortId.endsWith('_concrete_powder') ||
    shortId.endsWith('_terracotta') ||
    shortId === 'terracotta'
  ) {
    return 'Wool & Colored Blocks';
  }

  // Wood & Planks
  if (
    shortId.includes('planks') ||
    shortId.includes('_log') ||
    shortId.includes('_wood') ||
    shortId.includes('oak_') ||
    shortId.includes('spruce_') ||
    shortId.includes('birch_') ||
    shortId.includes('jungle_') ||
    shortId.includes('acacia_') ||
    shortId.includes('dark_oak_') ||
    shortId.includes('mangrove_') ||
    shortId.includes('cherry_') ||
    shortId.includes('bamboo_') ||
    shortId.includes('crimson_') ||
    shortId.includes('warped_') ||
    shortId === 'bookshelf' ||
    shortId === 'ladder' ||
    shortId === 'barrel' ||
    shortId === 'crafting_table'
  ) {
    if (shortId.endsWith('_leaves') || shortId.endsWith('_sapling')) {
      return 'Nature & Plants';
    }
    return 'Wood & Planks';
  }

  // Nature & Plants
  if (
    shortId.endsWith('_leaves') ||
    shortId.endsWith('_sapling') ||
    shortId === 'dirt' ||
    shortId === 'coarse_dirt' ||
    shortId === 'rooted_dirt' ||
    shortId === 'podzol' ||
    shortId === 'grass_block' ||
    shortId === 'mycelium' ||
    shortId === 'dirt_path' ||
    shortId === 'farmland' ||
    shortId === 'short_grass' ||
    shortId === 'tall_grass' ||
    shortId === 'fern' ||
    shortId === 'large_fern' ||
    shortId === 'dead_bush' ||
    shortId === 'vine' ||
    shortId === 'cactus' ||
    shortId === 'sugar_cane' ||
    shortId === 'lily_pad' ||
    shortId === 'pumpkin' ||
    shortId === 'carved_pumpkin' ||
    shortId === 'melon' ||
    shortId === 'hay_block' ||
    shortId === 'moss_block' ||
    shortId === 'wheat' ||
    shortId === 'dandelion' ||
    shortId === 'poppy' ||
    shortId === 'blue_orchid' ||
    shortId === 'allium' ||
    shortId === 'azure_bluet' ||
    shortId.endsWith('_tulip') ||
    shortId === 'oxeye_daisy' ||
    shortId === 'sunflower' ||
    shortId === 'lilac' ||
    shortId === 'rose_bush' ||
    shortId === 'peony' ||
    shortId.includes('mushroom') ||
    shortId === 'sponge' ||
    shortId === 'wet_sponge' ||
    shortId === 'snow' ||
    shortId === 'snow_block' ||
    shortId === 'powder_snow'
  ) {
    return 'Nature & Plants';
  }

  // Decoration Blocks
  if (
    shortId === 'torch' ||
    shortId === 'wall_torch' ||
    shortId === 'lantern' ||
    shortId === 'chain' ||
    shortId === 'chest' ||
    shortId === 'trapped_chest' ||
    shortId === 'ender_chest' ||
    shortId === 'furnace' ||
    shortId === 'blast_furnace' ||
    shortId === 'smoker' ||
    shortId === 'anvil' ||
    shortId === 'enchanting_table' ||
    shortId === 'brewing_stand' ||
    shortId === 'cauldron' ||
    shortId === 'beacon' ||
    shortId === 'flower_pot' ||
    shortId === 'jukebox' ||
    shortId === 'jack_o_lantern' ||
    shortId.endsWith('_bed') ||
    shortId.endsWith('_banner') ||
    shortId.endsWith('_candle') ||
    shortId === 'sea_lantern' ||
    shortId === 'cake' ||
    shortId === 'armor_stand'
  ) {
    return 'Decoration Blocks';
  }

  // Stone & Building Blocks
  if (
    shortId.includes('stone') ||
    shortId.includes('granite') ||
    shortId.includes('diorite') ||
    shortId.includes('andesite') ||
    shortId.includes('deepslate') ||
    shortId.includes('brick') ||
    shortId.includes('prismarine') ||
    shortId.includes('sand') ||
    shortId === 'gravel' ||
    shortId === 'clay' ||
    shortId === 'mud' ||
    shortId === 'packed_mud' ||
    shortId === 'bedrock' ||
    shortId === 'calcite' ||
    shortId === 'tuff' ||
    shortId === 'dripstone_block' ||
    shortId === 'bone_block' ||
    shortId.endsWith('_wall') ||
    shortId.endsWith('_slab') ||
    shortId.endsWith('_stairs')
  ) {
    return 'Stone & Building Blocks';
  }

  return 'Other';
}

function detectShape(shortId: string): BlockShape {
  if (shortId.endsWith('_slab')) return 'slab';
  if (shortId.endsWith('_stairs')) return 'stair';
  if (shortId.endsWith('_pane') || shortId === 'iron_bars') return 'pane';
  if (shortId.endsWith('_fence') || shortId.endsWith('_fence_gate')) return 'fence';
  if (shortId.includes('torch')) return 'torch';
  if (shortId.endsWith('_carpet') || shortId === 'snow' || shortId.endsWith('_pressure_plate')) {
    return 'carpet';
  }
  if (
    shortId.endsWith('_leaves')
  ) {
    return 'foliage';
  }
  if (
    shortId === 'short_grass' ||
    shortId === 'tall_grass' ||
    shortId === 'fern' ||
    shortId === 'dandelion' ||
    shortId === 'poppy' ||
    shortId.endsWith('_sapling')
  ) {
    return 'cross';
  }
  return 'cube';
}

const metaCache = new Map<string, BlockMeta>();

export function getBlockMeta(blockId: string): BlockMeta {
  const norm = normalizeBlockId(blockId);
  const cached = metaCache.get(norm);
  if (cached) return cached;

  const shortId = norm.replace(/^minecraft:/, '');
  const color = detectColorFromId(shortId);
  const category = detectCategory(shortId);
  const shape = detectShape(shortId);

  const isGlassLike =
    shortId.includes('glass') ||
    shortId === 'ice' ||
    shortId === 'frosted_ice' ||
    shortId === 'water' ||
    shortId === 'slime_block' ||
    shortId === 'honey_block' ||
    shortId === 'barrier';

  const isFoliage = shape === 'foliage';
  const emissive = EMISSIVE_IDS.has(shortId);

  let opacity = 1;
  if (shortId === 'glass' || shortId === 'glass_pane') opacity = 0.38;
  else if (shortId.includes('stained_glass')) opacity = 0.48;
  else if (shortId === 'tinted_glass') opacity = 0.65;
  else if (shortId === 'ice' || shortId === 'frosted_ice') opacity = 0.62;
  else if (shortId === 'water') opacity = 0.56;
  else if (shortId === 'slime_block' || shortId === 'honey_block') opacity = 0.72;
  else if (isFoliage) opacity = 0.92;
  else if (shortId === 'barrier') opacity = 0.25;

  const meta: BlockMeta = {
    id: norm,
    name: formatBlockDisplayName(norm),
    category,
    color,
    opacity,
    transparent: isGlassLike || opacity < 1,
    emissive,
    shape,
  };
  metaCache.set(norm, meta);
  return meta;
}

/** Curated list of common Minecraft building blocks for quick replacement search */
export const COMMON_BLOCK_IDS: string[] = [
  'minecraft:air',
  'minecraft:stone',
  'minecraft:cobblestone',
  'minecraft:mossy_cobblestone',
  'minecraft:stone_bricks',
  'minecraft:mossy_stone_bricks',
  'minecraft:cracked_stone_bricks',
  'minecraft:chiseled_stone_bricks',
  'minecraft:granite',
  'minecraft:polished_granite',
  'minecraft:diorite',
  'minecraft:polished_diorite',
  'minecraft:andesite',
  'minecraft:polished_andesite',
  'minecraft:deepslate',
  'minecraft:cobbled_deepslate',
  'minecraft:deepslate_bricks',
  'minecraft:deepslate_tiles',
  'minecraft:bricks',
  'minecraft:dirt',
  'minecraft:coarse_dirt',
  'minecraft:grass_block',
  'minecraft:sand',
  'minecraft:red_sand',
  'minecraft:sandstone',
  'minecraft:cut_sandstone',
  'minecraft:smooth_sandstone',
  'minecraft:red_sandstone',
  'minecraft:gravel',
  'minecraft:clay',
  'minecraft:obsidian',
  'minecraft:crying_obsidian',
  'minecraft:bedrock',
  'minecraft:snow_block',
  'minecraft:ice',
  'minecraft:packed_ice',
  'minecraft:blue_ice',
  'minecraft:oak_planks',
  'minecraft:spruce_planks',
  'minecraft:birch_planks',
  'minecraft:jungle_planks',
  'minecraft:acacia_planks',
  'minecraft:dark_oak_planks',
  'minecraft:mangrove_planks',
  'minecraft:cherry_planks',
  'minecraft:oak_log',
  'minecraft:spruce_log',
  'minecraft:birch_log',
  'minecraft:dark_oak_log',
  'minecraft:oak_stairs',
  'minecraft:spruce_stairs',
  'minecraft:birch_stairs',
  'minecraft:cobblestone_stairs',
  'minecraft:stone_brick_stairs',
  'minecraft:quartz_stairs',
  'minecraft:oak_slab',
  'minecraft:spruce_slab',
  'minecraft:birch_slab',
  'minecraft:stone_slab',
  'minecraft:stone_brick_slab',
  'minecraft:quartz_slab',
  'minecraft:oak_fence',
  'minecraft:spruce_fence',
  'minecraft:oak_leaves',
  'minecraft:spruce_leaves',
  'minecraft:birch_leaves',
  'minecraft:cherry_leaves',
  'minecraft:glass',
  'minecraft:tinted_glass',
  'minecraft:glass_pane',
  'minecraft:white_stained_glass',
  'minecraft:light_blue_stained_glass',
  'minecraft:cyan_stained_glass',
  'minecraft:blue_stained_glass',
  'minecraft:black_stained_glass',
  'minecraft:red_stained_glass',
  'minecraft:gray_stained_glass',
  'minecraft:white_wool',
  'minecraft:orange_wool',
  'minecraft:magenta_wool',
  'minecraft:light_blue_wool',
  'minecraft:yellow_wool',
  'minecraft:lime_wool',
  'minecraft:pink_wool',
  'minecraft:gray_wool',
  'minecraft:light_gray_wool',
  'minecraft:cyan_wool',
  'minecraft:purple_wool',
  'minecraft:blue_wool',
  'minecraft:brown_wool',
  'minecraft:green_wool',
  'minecraft:red_wool',
  'minecraft:black_wool',
  'minecraft:white_concrete',
  'minecraft:orange_concrete',
  'minecraft:yellow_concrete',
  'minecraft:lime_concrete',
  'minecraft:cyan_concrete',
  'minecraft:light_blue_concrete',
  'minecraft:blue_concrete',
  'minecraft:purple_concrete',
  'minecraft:red_concrete',
  'minecraft:gray_concrete',
  'minecraft:light_gray_concrete',
  'minecraft:black_concrete',
  'minecraft:terracotta',
  'minecraft:white_terracotta',
  'minecraft:light_gray_terracotta',
  'minecraft:gray_terracotta',
  'minecraft:brown_terracotta',
  'minecraft:red_terracotta',
  'minecraft:cyan_terracotta',
  'minecraft:black_terracotta',
  'minecraft:quartz_block',
  'minecraft:smooth_quartz',
  'minecraft:quartz_pillar',
  'minecraft:iron_block',
  'minecraft:gold_block',
  'minecraft:diamond_block',
  'minecraft:emerald_block',
  'minecraft:lapis_block',
  'minecraft:redstone_block',
  'minecraft:coal_block',
  'minecraft:copper_block',
  'minecraft:prismarine',
  'minecraft:prismarine_bricks',
  'minecraft:dark_prismarine',
  'minecraft:sea_lantern',
  'minecraft:glowstone',
  'minecraft:shroomlight',
  'minecraft:netherrack',
  'minecraft:nether_bricks',
  'minecraft:red_nether_bricks',
  'minecraft:blackstone',
  'minecraft:polished_blackstone_bricks',
  'minecraft:basalt',
  'minecraft:polished_basalt',
  'minecraft:soul_sand',
  'minecraft:magma_block',
  'minecraft:end_stone',
  'minecraft:end_stone_bricks',
  'minecraft:purpur_block',
  'minecraft:purpur_pillar',
  'minecraft:bookshelf',
  'minecraft:chest',
  'minecraft:barrel',
  'minecraft:torch',
  'minecraft:lantern',
  'minecraft:redstone_lamp',
  'minecraft:slime_block',
  'minecraft:honey_block',
  'minecraft:bone_block',
  'minecraft:hay_block',
  'minecraft:iron_bars',
  'minecraft:calcite',
  'minecraft:tuff',
  'minecraft:water',
  'minecraft:lava',
];
