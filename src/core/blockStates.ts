/**
 * Block state string parser, canonicalizer, and safe property transfer
 * when replacing one Minecraft block type with another.
 */
import type { PaletteEntry } from './types';

export function normalizeBlockId(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return 'minecraft:air';
  return trimmed.includes(':') ? trimmed : `minecraft:${trimmed}`;
}

export function isAirBlock(blockId: string): boolean {
  const norm = normalizeBlockId(blockId);
  return (
    norm === 'minecraft:air' ||
    norm === 'minecraft:cave_air' ||
    norm === 'minecraft:void_air'
  );
}

export function parseBlockState(rawState: string): {
  blockId: string;
  properties: Record<string, string>;
  stateString: string;
} {
  const trimmed = rawState.trim();
  const bracketIdx = trimmed.indexOf('[');
  if (bracketIdx === -1) {
    const blockId = normalizeBlockId(trimmed);
    return { blockId, properties: {}, stateString: blockId };
  }
  const blockId = normalizeBlockId(trimmed.slice(0, bracketIdx));
  const endIdx = trimmed.lastIndexOf(']');
  const propsStr = endIdx > bracketIdx ? trimmed.slice(bracketIdx + 1, endIdx) : '';
  const properties: Record<string, string> = {};
  if (propsStr.trim()) {
    for (const pair of propsStr.split(',')) {
      const eq = pair.indexOf('=');
      if (eq === -1) continue;
      const k = pair.slice(0, eq).trim();
      const v = pair.slice(eq + 1).trim();
      if (k) properties[k] = v;
    }
  }
  return {
    blockId,
    properties,
    stateString: formatBlockState(blockId, properties),
  };
}

export function formatBlockState(
  blockId: string,
  properties?: Record<string, string>
): string {
  const norm = normalizeBlockId(blockId);
  if (!properties) return norm;
  const keys = Object.keys(properties).sort();
  if (keys.length === 0) return norm;
  const body = keys.map((k) => `${k}=${properties[k]}`).join(',');
  return `${norm}[${body}]`;
}

export function createPaletteEntry(
  blockId: string,
  properties: Record<string, string> = {},
  legacy?: { id: number; data: number }
): PaletteEntry {
  const norm = normalizeBlockId(blockId);
  return {
    blockId: norm,
    properties: { ...properties },
    stateString: formatBlockState(norm, properties),
    ...(legacy ? { legacyId: legacy.id, legacyData: legacy.data } : {}),
  };
}

/**
 * Determine the supported state property names for a Minecraft block ID
 * so we only transfer genuinely valid properties during block replacement.
 */
export function getSupportedProperties(blockId: string): Set<string> {
  const id = normalizeBlockId(blockId).replace(/^minecraft:/, '');

  if (id.endsWith('_stairs')) {
    return new Set(['facing', 'half', 'shape', 'waterlogged']);
  }
  if (id.endsWith('_slab')) {
    return new Set(['type', 'waterlogged']);
  }
  if (id.endsWith('_fence_gate')) {
    return new Set(['facing', 'in_wall', 'open', 'powered']);
  }
  if (id.endsWith('_fence')) {
    return new Set(['east', 'north', 'south', 'waterlogged', 'west']);
  }
  if (id.endsWith('_wall')) {
    return new Set(['east', 'north', 'south', 'up', 'waterlogged', 'west']);
  }
  if (id.endsWith('_pane') || id === 'iron_bars') {
    return new Set(['east', 'north', 'south', 'waterlogged', 'west']);
  }
  if (id.endsWith('_door')) {
    return new Set(['facing', 'half', 'hinge', 'open', 'powered']);
  }
  if (id.endsWith('_trapdoor')) {
    return new Set(['facing', 'half', 'open', 'powered', 'waterlogged']);
  }
  if (id.endsWith('_log') || id.endsWith('_wood') || id.endsWith('_stem') || id.endsWith('_hyphae') || id.endsWith('_pillar') || id === 'hay_block' || id === 'bone_block' || id === 'basalt' || id === 'polished_basalt' || id === 'deepslate') {
    return new Set(['axis']);
  }
  if (id.endsWith('_leaves')) {
    return new Set(['distance', 'persistent', 'waterlogged']);
  }
  if (id.endsWith('_button')) {
    return new Set(['face', 'facing', 'powered']);
  }
  if (id.endsWith('_pressure_plate')) {
    return new Set(['powered']);
  }
  if (id.endsWith('_wall_torch')) {
    return new Set(['facing']);
  }
  if (id.endsWith('_bed')) {
    return new Set(['facing', 'occupied', 'part']);
  }
  if (id.endsWith('_sign') && !id.includes('wall_')) {
    return new Set(['rotation', 'waterlogged']);
  }
  if (id.endsWith('_wall_sign')) {
    return new Set(['facing', 'waterlogged']);
  }
  if (id === 'ladder' || id === 'chest' || id === 'trapped_chest' || id === 'ender_chest') {
    return new Set(['facing', 'waterlogged']);
  }
  if (id === 'furnace' || id === 'blast_furnace' || id === 'smoker') {
    return new Set(['facing', 'lit']);
  }
  if (id === 'piston' || id === 'sticky_piston') {
    return new Set(['extended', 'facing']);
  }
  if (id === 'observer') {
    return new Set(['facing', 'powered']);
  }
  if (id === 'dispenser' || id === 'dropper') {
    return new Set(['facing', 'triggered']);
  }
  if (id === 'hopper') {
    return new Set(['enabled', 'facing']);
  }
  if (id === 'repeater') {
    return new Set(['delay', 'facing', 'locked', 'powered']);
  }
  if (id === 'comparator') {
    return new Set(['facing', 'mode', 'powered']);
  }
  if (id === 'redstone_wire') {
    return new Set(['east', 'north', 'power', 'south', 'west']);
  }
  if (id === 'redstone_lamp') {
    return new Set(['lit']);
  }
  if (id === 'snow') {
    return new Set(['layers']);
  }
  if (id === 'grass_block' || id === 'mycelium' || id === 'podzol') {
    return new Set(['snowy']);
  }
  if (id === 'water' || id === 'lava') {
    return new Set(['level']);
  }
  if (id === 'lantern' || id === 'soul_lantern') {
    return new Set(['hanging', 'waterlogged']);
  }
  if (id === 'chain') {
    return new Set(['axis', 'waterlogged']);
  }
  if (id === 'barrel') {
    return new Set(['facing', 'open']);
  }
  if (id === 'glazed_terracotta' || id.endsWith('_glazed_terracotta')) {
    return new Set(['facing']);
  }
  if (id.endsWith('_carpet') || id.endsWith('_wool') || id.endsWith('_concrete') || id.endsWith('_concrete_powder') || id.endsWith('_terracotta') || id.endsWith('_stained_glass')) {
    return new Set();
  }
  // Full solid blocks typically have no state properties
  return new Set();
}

/**
 * Transfer compatible properties from a source state to a target block ID.
 * Returns the resulting properties and any property keys that had to be dropped.
 */
export function transferBlockStateProperties(
  sourceProps: Record<string, string>,
  targetBlockId: string,
  preserveStates: boolean
): { properties: Record<string, string>; droppedKeys: string[] } {
  const sourceKeys = Object.keys(sourceProps);
  if (sourceKeys.length === 0) {
    return { properties: {}, droppedKeys: [] };
  }
  if (!preserveStates) {
    return { properties: {}, droppedKeys: sourceKeys };
  }

  const supported = getSupportedProperties(targetBlockId);
  const transferred: Record<string, string> = {};
  const droppedKeys: string[] = [];

  for (const key of sourceKeys) {
    if (supported.has(key)) {
      transferred[key] = sourceProps[key];
    } else {
      droppedKeys.push(key);
    }
  }
  return { properties: transferred, droppedKeys };
}

export function formatBlockDisplayName(blockId: string): string {
  const stripped = normalizeBlockId(blockId).replace(/^minecraft:/, '');
  return stripped
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
