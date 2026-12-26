/**
 * Fast, exact material counting, stack calculation, sorting, and export formatting.
 */
import { getBlockMeta } from './blockCatalog';
import { isAirBlock } from './blockStates';
import type {
  MaterialCategory,
  MaterialItem,
  PaletteEntry,
  SortMode,
} from './types';

export interface MaterialStats {
  materials: MaterialItem[];
  totalBlocks: number;
  nonAirBlocks: number;
  airBlocks: number;
  uniqueBlockTypes: number;
  uniqueNonAirTypes: number;
  totalStacks: number;
  totalRemaining: number;
  paletteCounts: Uint32Array;
}

export function computeMaterials(
  blocks: Uint32Array,
  palette: PaletteEntry[],
  stackSize = 64
): MaterialStats {
  const paletteCounts = new Uint32Array(palette.length);
  for (let i = 0; i < blocks.length; i++) {
    paletteCounts[blocks[i]]++;
  }

  const byBlockId = new Map<
    string,
    {
      quantity: number;
      states: { stateString: string; count: number }[];
      isAir: boolean;
    }
  >();

  let airBlocks = 0;
  let nonAirBlocks = 0;

  for (let pid = 0; pid < palette.length; pid++) {
    const count = paletteCounts[pid];
    if (count === 0) continue;
    const entry = palette[pid];
    const air = isAirBlock(entry.blockId);
    if (air) airBlocks += count;
    else nonAirBlocks += count;

    let agg = byBlockId.get(entry.blockId);
    if (!agg) {
      agg = { quantity: 0, states: [], isAir: air };
      byBlockId.set(entry.blockId, agg);
    }
    agg.quantity += count;
    agg.states.push({ stateString: entry.stateString, count });
  }

  const totalBlocks = blocks.length;
  const materials: MaterialItem[] = [];
  let totalStacks = 0;
  let totalRemaining = 0;

  for (const [blockId, agg] of byBlockId.entries()) {
    const meta = getBlockMeta(blockId);
    const stacks = Math.floor(agg.quantity / stackSize);
    const remaining = agg.quantity % stackSize;
    if (!agg.isAir) {
      totalStacks += stacks;
      totalRemaining += remaining;
    }
    agg.states.sort((a, b) => b.count - a.count);

    materials.push({
      blockId,
      name: meta.name,
      category: meta.category,
      quantity: agg.quantity,
      percentage: !agg.isAir && nonAirBlocks > 0 ? (agg.quantity / nonAirBlocks) * 100 : 0,
      percentageAll: totalBlocks > 0 ? (agg.quantity / totalBlocks) * 100 : 0,
      stacks,
      remaining,
      color: meta.color,
      stateCount: agg.states.length,
      states: agg.states,
      isAir: agg.isAir,
    });
  }

  materials.sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name));

  return {
    materials,
    totalBlocks,
    nonAirBlocks,
    airBlocks,
    uniqueBlockTypes: materials.length,
    uniqueNonAirTypes: materials.filter((m) => !m.isAir).length,
    totalStacks,
    totalRemaining,
    paletteCounts,
  };
}

export function sortMaterials(items: MaterialItem[], mode: SortMode): MaterialItem[] {
  const copy = [...items];
  switch (mode) {
    case 'qty-desc':
      return copy.sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name));
    case 'qty-asc':
      return copy.sort((a, b) => a.quantity - b.quantity || a.name.localeCompare(b.name));
    case 'name-asc':
      return copy.sort((a, b) => a.name.localeCompare(b.name));
    case 'name-desc':
      return copy.sort((a, b) => b.name.localeCompare(a.name));
    case 'id-asc':
      return copy.sort((a, b) => a.blockId.localeCompare(b.blockId));
    case 'category':
      return copy.sort(
        (a, b) =>
          a.category.localeCompare(b.category) ||
          b.quantity - a.quantity ||
          a.name.localeCompare(b.name)
      );
    case 'stacks-desc':
      return copy.sort(
        (a, b) =>
          b.stacks - a.stacks || b.remaining - a.remaining || a.name.localeCompare(b.name)
      );
    case 'pct-desc':
      return copy.sort((a, b) => b.percentage - a.percentage || b.quantity - a.quantity);
    default:
      return copy;
  }
}

export function formatCopyText(items: MaterialItem[]): string {
  return items
    .map((item) => {
      const code = item.blockId.replace(/^minecraft:/, '').toUpperCase();
      return `${code} x${item.quantity}`;
    })
    .join('\n');
}

export function formatTxtReport(
  items: MaterialItem[],
  schematicName: string,
  stackSize: number,
  categorized: boolean
): string {
  const totalQty = items.reduce((s, i) => s + i.quantity, 0);
  const lines: string[] = [
    `SchemCraft Material List — ${schematicName}`,
    `Stack Size: ${stackSize} | Unique Blocks: ${items.length} | Total Items: ${totalQty.toLocaleString()}`,
    '='.repeat(68),
    '',
  ];

  if (categorized) {
    const groups = new Map<MaterialCategory, MaterialItem[]>();
    for (const item of items) {
      const list = groups.get(item.category) ?? [];
      list.push(item);
      groups.set(item.category, list);
    }
    for (const [cat, list] of groups.entries()) {
      const catSum = list.reduce((s, i) => s + i.quantity, 0);
      lines.push(`[${cat}] — ${catSum.toLocaleString()} items (${list.length} types)`);
      for (const item of list) {
        const stacks = Math.floor(item.quantity / stackSize);
        const rem = item.quantity % stackSize;
        lines.push(
          `  ${item.name.padEnd(28)} ${String(item.quantity).padStart(8)}   ${stacks} st + ${rem}`
        );
      }
      lines.push('');
    }
  } else {
    lines.push(
      `${'Block'.padEnd(28)} ${'Minecraft ID'.padEnd(32)} ${'Qty'.padStart(8)}  Stacks`
    );
    lines.push('-'.repeat(82));
    for (const item of items) {
      const stacks = Math.floor(item.quantity / stackSize);
      const rem = item.quantity % stackSize;
      lines.push(
        `${item.name.padEnd(28)} ${item.blockId.padEnd(32)} ${String(item.quantity).padStart(8)}  ${stacks} st + ${rem}`
      );
    }
  }

  return lines.join('\n');
}

export function formatCsvReport(items: MaterialItem[], stackSize: number): string {
  const esc = (v: string | number) => {
    const s = String(v);
    return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'Block Name',
    'Minecraft ID',
    'Category',
    'Quantity',
    'Stacks',
    'Remaining',
    'Percentage (%)',
    'State Variants',
  ].join(',');
  const rows = items.map((item) =>
    [
      esc(item.name),
      esc(item.blockId),
      esc(item.category),
      item.quantity,
      Math.floor(item.quantity / stackSize),
      item.quantity % stackSize,
      item.percentage.toFixed(2),
      item.stateCount,
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export function formatJsonReport(
  items: MaterialItem[],
  schematicName: string,
  stackSize: number
): string {
  return JSON.stringify(
    {
      schematic: schematicName,
      generatedAt: new Date().toISOString(),
      stackSize,
      uniqueBlockTypes: items.length,
      totalItems: items.reduce((s, i) => s + i.quantity, 0),
      materials: items.map((i) => ({
        name: i.name,
        id: i.blockId,
        category: i.category,
        quantity: i.quantity,
        stacks: Math.floor(i.quantity / stackSize),
        remaining: i.quantity % stackSize,
        percentage: Number(i.percentage.toFixed(3)),
        states: i.states,
      })),
    },
    null,
    2
  );
}
