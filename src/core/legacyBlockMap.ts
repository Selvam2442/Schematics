/**
 * Comprehensive bidirectional mapping between Legacy MCEdit/Alpha numeric block IDs
 * (plus 4-bit data values) and modern namespaced Minecraft block IDs.
 */
import { normalizeBlockId } from './blockStates';

const COLORS_16 = [
  'white',
  'orange',
  'magenta',
  'light_blue',
  'yellow',
  'lime',
  'pink',
  'gray',
  'light_gray',
  'cyan',
  'purple',
  'blue',
  'brown',
  'green',
  'red',
  'black',
];

const WOOD_6 = ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak'];

const LEGACY_TO_MODERN: Record<string, string> = {};
const MODERN_TO_LEGACY: Record<string, { id: number; data: number }> = {};

function reg(id: number, data: number | null, modernId: string, preferredReverse = true) {
  const full = normalizeBlockId(modernId);
  if (data === null) {
    for (let d = 0; d < 16; d++) {
      LEGACY_TO_MODERN[`${id}:${d}`] = full;
    }
    if (preferredReverse && !(full in MODERN_TO_LEGACY)) {
      MODERN_TO_LEGACY[full] = { id, data: 0 };
    }
  } else {
    LEGACY_TO_MODERN[`${id}:${data}`] = full;
    if (preferredReverse && !(full in MODERN_TO_LEGACY)) {
      MODERN_TO_LEGACY[full] = { id, data };
    }
  }
}

// Core blocks
reg(0, null, 'minecraft:air');
reg(1, 0, 'minecraft:stone');
reg(1, 1, 'minecraft:granite');
reg(1, 2, 'minecraft:polished_granite');
reg(1, 3, 'minecraft:diorite');
reg(1, 4, 'minecraft:polished_diorite');
reg(1, 5, 'minecraft:andesite');
reg(1, 6, 'minecraft:polished_andesite');
reg(2, null, 'minecraft:grass_block');
reg(3, 0, 'minecraft:dirt');
reg(3, 1, 'minecraft:coarse_dirt');
reg(3, 2, 'minecraft:podzol');
reg(4, null, 'minecraft:cobblestone');
WOOD_6.forEach((w, i) => reg(5, i, `minecraft:${w}_planks`));
WOOD_6.forEach((w, i) => reg(6, i, `minecraft:${w}_sapling`));
reg(7, null, 'minecraft:bedrock');
reg(8, null, 'minecraft:water');
reg(9, null, 'minecraft:water', false);
reg(10, null, 'minecraft:lava');
reg(11, null, 'minecraft:lava', false);
reg(12, 0, 'minecraft:sand');
reg(12, 1, 'minecraft:red_sand');
reg(13, null, 'minecraft:gravel');
reg(14, null, 'minecraft:gold_ore');
reg(15, null, 'minecraft:iron_ore');
reg(16, null, 'minecraft:coal_ore');

// Logs (lower 2 bits = wood type)
['oak', 'spruce', 'birch', 'jungle'].forEach((w, i) => {
  reg(17, i, `minecraft:${w}_log`);
  reg(17, i + 4, `minecraft:${w}_log`, false);
  reg(17, i + 8, `minecraft:${w}_log`, false);
  reg(17, i + 12, `minecraft:${w}_wood`, false);
  reg(18, i, `minecraft:${w}_leaves`);
  reg(18, i + 4, `minecraft:${w}_leaves`, false);
  reg(18, i + 8, `minecraft:${w}_leaves`, false);
  reg(18, i + 12, `minecraft:${w}_leaves`, false);
});

reg(19, 0, 'minecraft:sponge');
reg(19, 1, 'minecraft:wet_sponge');
reg(20, null, 'minecraft:glass');
reg(21, null, 'minecraft:lapis_ore');
reg(22, null, 'minecraft:lapis_block');
reg(23, null, 'minecraft:dispenser');
reg(24, 0, 'minecraft:sandstone');
reg(24, 1, 'minecraft:chiseled_sandstone');
reg(24, 2, 'minecraft:cut_sandstone');
reg(25, null, 'minecraft:note_block');
reg(26, null, 'minecraft:red_bed');
reg(27, null, 'minecraft:powered_rail');
reg(28, null, 'minecraft:detector_rail');
reg(29, null, 'minecraft:sticky_piston');
reg(30, null, 'minecraft:cobweb');
reg(31, 0, 'minecraft:dead_bush');
reg(31, 1, 'minecraft:short_grass');
reg(31, 2, 'minecraft:fern');
reg(32, null, 'minecraft:dead_bush', false);
reg(33, null, 'minecraft:piston');
reg(34, null, 'minecraft:piston_head');
COLORS_16.forEach((c, i) => reg(35, i, `minecraft:${c}_wool`));
reg(37, null, 'minecraft:dandelion');
reg(38, 0, 'minecraft:poppy');
reg(38, 1, 'minecraft:blue_orchid');
reg(38, 2, 'minecraft:allium');
reg(38, 3, 'minecraft:azure_bluet');
reg(38, 4, 'minecraft:red_tulip');
reg(38, 5, 'minecraft:orange_tulip');
reg(38, 6, 'minecraft:white_tulip');
reg(38, 7, 'minecraft:pink_tulip');
reg(38, 8, 'minecraft:oxeye_daisy');
reg(39, null, 'minecraft:brown_mushroom');
reg(40, null, 'minecraft:red_mushroom');
reg(41, null, 'minecraft:gold_block');
reg(42, null, 'minecraft:iron_block');

// Slabs
const STONE_SLABS = [
  'stone_slab',
  'sandstone_slab',
  'oak_slab',
  'cobblestone_slab',
  'brick_slab',
  'stone_brick_slab',
  'nether_brick_slab',
  'quartz_slab',
];
STONE_SLABS.forEach((s, i) => {
  reg(43, i, `minecraft:${s}`, false);
  reg(43, i + 8, `minecraft:${s}`, false);
  reg(44, i, `minecraft:${s}`);
  reg(44, i + 8, `minecraft:${s}`, false);
});

reg(45, null, 'minecraft:bricks');
reg(46, null, 'minecraft:tnt');
reg(47, null, 'minecraft:bookshelf');
reg(48, null, 'minecraft:mossy_cobblestone');
reg(49, null, 'minecraft:obsidian');
reg(50, null, 'minecraft:torch');
reg(51, null, 'minecraft:fire');
reg(52, null, 'minecraft:spawner');
reg(53, null, 'minecraft:oak_stairs');
reg(54, null, 'minecraft:chest');
reg(55, null, 'minecraft:redstone_wire');
reg(56, null, 'minecraft:diamond_ore');
reg(57, null, 'minecraft:diamond_block');
reg(58, null, 'minecraft:crafting_table');
reg(59, null, 'minecraft:wheat');
reg(60, null, 'minecraft:farmland');
reg(61, null, 'minecraft:furnace');
reg(62, null, 'minecraft:furnace', false);
reg(63, null, 'minecraft:oak_sign');
reg(64, null, 'minecraft:oak_door');
reg(65, null, 'minecraft:ladder');
reg(66, null, 'minecraft:rail');
reg(67, null, 'minecraft:cobblestone_stairs');
reg(68, null, 'minecraft:oak_wall_sign');
reg(69, null, 'minecraft:lever');
reg(70, null, 'minecraft:stone_pressure_plate');
reg(71, null, 'minecraft:iron_door');
reg(72, null, 'minecraft:oak_pressure_plate');
reg(73, null, 'minecraft:redstone_ore');
reg(74, null, 'minecraft:redstone_ore', false);
reg(75, null, 'minecraft:redstone_torch', false);
reg(76, null, 'minecraft:redstone_torch');
reg(77, null, 'minecraft:stone_button');
reg(78, null, 'minecraft:snow');
reg(79, null, 'minecraft:ice');
reg(80, null, 'minecraft:snow_block');
reg(81, null, 'minecraft:cactus');
reg(82, null, 'minecraft:clay');
reg(83, null, 'minecraft:sugar_cane');
reg(84, null, 'minecraft:jukebox');
reg(85, null, 'minecraft:oak_fence');
reg(86, null, 'minecraft:carved_pumpkin');
reg(87, null, 'minecraft:netherrack');
reg(88, null, 'minecraft:soul_sand');
reg(89, null, 'minecraft:glowstone');
reg(90, null, 'minecraft:nether_portal');
reg(91, null, 'minecraft:jack_o_lantern');
reg(92, null, 'minecraft:cake');
reg(93, null, 'minecraft:repeater');
reg(94, null, 'minecraft:repeater', false);
COLORS_16.forEach((c, i) => reg(95, i, `minecraft:${c}_stained_glass`));
reg(96, null, 'minecraft:oak_trapdoor');
reg(97, 0, 'minecraft:infested_stone');
reg(97, 1, 'minecraft:infested_cobblestone');
reg(97, 2, 'minecraft:infested_stone_bricks');
reg(98, 0, 'minecraft:stone_bricks');
reg(98, 1, 'minecraft:mossy_stone_bricks');
reg(98, 2, 'minecraft:cracked_stone_bricks');
reg(98, 3, 'minecraft:chiseled_stone_bricks');
reg(99, null, 'minecraft:brown_mushroom_block');
reg(100, null, 'minecraft:red_mushroom_block');
reg(101, null, 'minecraft:iron_bars');
reg(102, null, 'minecraft:glass_pane');
reg(103, null, 'minecraft:melon');
reg(106, null, 'minecraft:vine');
reg(107, null, 'minecraft:oak_fence_gate');
reg(108, null, 'minecraft:brick_stairs');
reg(109, null, 'minecraft:stone_brick_stairs');
reg(110, null, 'minecraft:mycelium');
reg(111, null, 'minecraft:lily_pad');
reg(112, null, 'minecraft:nether_bricks');
reg(113, null, 'minecraft:nether_brick_fence');
reg(114, null, 'minecraft:nether_brick_stairs');
reg(115, null, 'minecraft:nether_wart');
reg(116, null, 'minecraft:enchanting_table');
reg(117, null, 'minecraft:brewing_stand');
reg(118, null, 'minecraft:cauldron');
reg(119, null, 'minecraft:end_portal');
reg(120, null, 'minecraft:end_portal_frame');
reg(121, null, 'minecraft:end_stone');
reg(122, null, 'minecraft:dragon_egg');
reg(123, null, 'minecraft:redstone_lamp');
reg(124, null, 'minecraft:redstone_lamp', false);
WOOD_6.forEach((w, i) => {
  reg(125, i, `minecraft:${w}_slab`, false);
  reg(126, i, `minecraft:${w}_slab`);
  reg(126, i + 8, `minecraft:${w}_slab`, false);
});
reg(128, null, 'minecraft:sandstone_stairs');
reg(129, null, 'minecraft:emerald_ore');
reg(130, null, 'minecraft:ender_chest');
reg(131, null, 'minecraft:tripwire_hook');
reg(132, null, 'minecraft:tripwire');
reg(133, null, 'minecraft:emerald_block');
reg(134, null, 'minecraft:spruce_stairs');
reg(135, null, 'minecraft:birch_stairs');
reg(136, null, 'minecraft:jungle_stairs');
reg(137, null, 'minecraft:command_block');
reg(138, null, 'minecraft:beacon');
reg(139, 0, 'minecraft:cobblestone_wall');
reg(139, 1, 'minecraft:mossy_cobblestone_wall');
reg(140, null, 'minecraft:flower_pot');
reg(143, null, 'minecraft:oak_button');
reg(145, null, 'minecraft:anvil');
reg(146, null, 'minecraft:trapped_chest');
reg(147, null, 'minecraft:light_weighted_pressure_plate');
reg(148, null, 'minecraft:heavy_weighted_pressure_plate');
reg(149, null, 'minecraft:comparator');
reg(150, null, 'minecraft:comparator', false);
reg(151, null, 'minecraft:daylight_detector');
reg(152, null, 'minecraft:redstone_block');
reg(153, null, 'minecraft:nether_quartz_ore');
reg(154, null, 'minecraft:hopper');
reg(155, 0, 'minecraft:quartz_block');
reg(155, 1, 'minecraft:chiseled_quartz_block');
reg(155, 2, 'minecraft:quartz_pillar');
reg(155, 3, 'minecraft:quartz_pillar', false);
reg(155, 4, 'minecraft:quartz_pillar', false);
reg(156, null, 'minecraft:quartz_stairs');
reg(157, null, 'minecraft:activator_rail');
reg(158, null, 'minecraft:dropper');
COLORS_16.forEach((c, i) => reg(159, i, `minecraft:${c}_terracotta`));
COLORS_16.forEach((c, i) => reg(160, i, `minecraft:${c}_stained_glass_pane`));
['acacia', 'dark_oak'].forEach((w, i) => {
  reg(161, i, `minecraft:${w}_leaves`);
  reg(161, i + 4, `minecraft:${w}_leaves`, false);
  reg(161, i + 8, `minecraft:${w}_leaves`, false);
  reg(161, i + 12, `minecraft:${w}_leaves`, false);
  reg(162, i, `minecraft:${w}_log`);
  reg(162, i + 4, `minecraft:${w}_log`, false);
  reg(162, i + 8, `minecraft:${w}_log`, false);
  reg(162, i + 12, `minecraft:${w}_wood`, false);
});
reg(163, null, 'minecraft:acacia_stairs');
reg(164, null, 'minecraft:dark_oak_stairs');
reg(165, null, 'minecraft:slime_block');
reg(166, null, 'minecraft:barrier');
reg(167, null, 'minecraft:iron_trapdoor');
reg(168, 0, 'minecraft:prismarine');
reg(168, 1, 'minecraft:prismarine_bricks');
reg(168, 2, 'minecraft:dark_prismarine');
reg(169, null, 'minecraft:sea_lantern');
reg(170, null, 'minecraft:hay_block');
COLORS_16.forEach((c, i) => reg(171, i, `minecraft:${c}_carpet`));
reg(172, null, 'minecraft:terracotta');
reg(173, null, 'minecraft:coal_block');
reg(174, null, 'minecraft:packed_ice');
reg(175, 0, 'minecraft:sunflower');
reg(175, 1, 'minecraft:lilac');
reg(175, 2, 'minecraft:tall_grass');
reg(175, 3, 'minecraft:large_fern');
reg(175, 4, 'minecraft:rose_bush');
reg(175, 5, 'minecraft:peony');
reg(179, 0, 'minecraft:red_sandstone');
reg(179, 1, 'minecraft:chiseled_red_sandstone');
reg(179, 2, 'minecraft:cut_red_sandstone');
reg(180, null, 'minecraft:red_sandstone_stairs');
reg(181, null, 'minecraft:red_sandstone_slab', false);
reg(182, null, 'minecraft:red_sandstone_slab');
reg(183, null, 'minecraft:spruce_fence_gate');
reg(184, null, 'minecraft:birch_fence_gate');
reg(185, null, 'minecraft:jungle_fence_gate');
reg(186, null, 'minecraft:dark_oak_fence_gate');
reg(187, null, 'minecraft:acacia_fence_gate');
reg(188, null, 'minecraft:spruce_fence');
reg(189, null, 'minecraft:birch_fence');
reg(190, null, 'minecraft:jungle_fence');
reg(191, null, 'minecraft:dark_oak_fence');
reg(192, null, 'minecraft:acacia_fence');
reg(198, null, 'minecraft:end_rod');
reg(199, null, 'minecraft:chorus_plant');
reg(200, null, 'minecraft:chorus_flower');
reg(201, null, 'minecraft:purpur_block');
reg(202, null, 'minecraft:purpur_pillar');
reg(203, null, 'minecraft:purpur_stairs');
reg(204, null, 'minecraft:purpur_slab', false);
reg(205, null, 'minecraft:purpur_slab');
reg(206, null, 'minecraft:end_stone_bricks');
reg(208, null, 'minecraft:dirt_path');
reg(210, null, 'minecraft:repeating_command_block');
reg(211, null, 'minecraft:chain_command_block');
reg(212, null, 'minecraft:frosted_ice');
reg(213, null, 'minecraft:magma_block');
reg(214, null, 'minecraft:nether_wart_block');
reg(215, null, 'minecraft:red_nether_bricks');
reg(216, null, 'minecraft:bone_block');
reg(218, null, 'minecraft:observer');
COLORS_16.forEach((c, i) => reg(219 + i, null, `minecraft:${c}_shulker_box`));
COLORS_16.forEach((c, i) => reg(235 + i, null, `minecraft:${c}_glazed_terracotta`));
COLORS_16.forEach((c, i) => reg(251, i, `minecraft:${c}_concrete`));
COLORS_16.forEach((c, i) => reg(252, i, `minecraft:${c}_concrete_powder`));
reg(255, null, 'minecraft:structure_block');

export function legacyToModernId(id: number, data: number): string {
  const exact = LEGACY_TO_MODERN[`${id}:${data}`];
  if (exact) return exact;
  const fallback = LEGACY_TO_MODERN[`${id}:0`];
  if (fallback) return fallback;
  return `minecraft:legacy_${id}_${data}`;
}

export function modernToLegacyId(modernId: string): { id: number; data: number } | null {
  const norm = normalizeBlockId(modernId);
  const direct = MODERN_TO_LEGACY[norm];
  if (direct) return direct;
  const legacyMatch = /^minecraft:legacy_(\d+)_(\d+)$/.exec(norm);
  if (legacyMatch) {
    return { id: Number(legacyMatch[1]), data: Number(legacyMatch[2]) };
  }
  return null;
}

export function hasLegacyMapping(modernId: string): boolean {
  return modernToLegacyId(modernId) !== null;
}
