import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BOOK_OPTIONS,
  generateBookPages,
} from '../bookExporter';
import { sortMaterials } from '../materialAnalyzer';
import type { MaterialItem, SortMode } from '../types';

function makeItem(
  blockId: string,
  name: string,
  quantity: number,
  category: MaterialItem['category'] = 'Stone & Building Blocks',
  isAir = false
): MaterialItem {
  return {
    blockId,
    name,
    category,
    quantity,
    percentage: 10,
    percentageAll: 10,
    stacks: Math.floor(quantity / 64),
    remaining: quantity % 64,
    color: '#888888',
    stateCount: 1,
    states: [{ stateString: blockId, count: quantity }],
    isAir,
  };
}

const SAMPLE_ITEMS: MaterialItem[] = [
  makeItem('minecraft:air', 'Air', 5000, 'Other', true),
  makeItem('minecraft:stone', 'Stone', 1200, 'Stone & Building Blocks'),
  makeItem('minecraft:oak_planks', 'Oak Planks', 850, 'Wood & Planks'),
  makeItem('minecraft:black_wool', 'Black Wool', 500, 'Wool & Colored Blocks'),
  makeItem('minecraft:glass', 'Glass', 320, 'Glass & Transparent Blocks'),
  makeItem('minecraft:dirt', 'Dirt', 250, 'Nature & Plants'),
  makeItem('minecraft:obsidian', 'Obsidian', 150, 'Nether Blocks'),
  makeItem('minecraft:white_wool', 'White Wool', 100, 'Wool & Colored Blocks'),
  makeItem('minecraft:polished_blackstone_bricks', 'Polished Blackstone Bricks', 95, 'Nether Blocks'),
  makeItem('minecraft:light_blue_stained_glass', 'Light Blue Stained Glass', 80, 'Glass & Transparent Blocks'),
  makeItem('minecraft:mossy_stone_bricks', 'Mossy Stone Bricks', 70, 'Stone & Building Blocks'),
  makeItem('minecraft:cracked_stone_bricks', 'Cracked Stone Bricks', 64, 'Stone & Building Blocks'),
  makeItem('minecraft:chiseled_stone_bricks', 'Chiseled Stone Bricks', 48, 'Stone & Building Blocks'),
  makeItem('minecraft:dark_oak_planks', 'Dark Oak Planks', 40, 'Wood & Planks'),
  makeItem('minecraft:spruce_log', 'Spruce Log', 32, 'Wood & Planks'),
  makeItem('minecraft:glowstone', 'Glowstone', 16, 'Nether Blocks'),
];

describe('Minecraft Book & Quill Export', () => {
  it('excludes air blocks by default and never omits or duplicates any material', () => {
    const res = generateBookPages(SAMPLE_ITEMS, DEFAULT_BOOK_OPTIONS);
    const nonAir = SAMPLE_ITEMS.filter((i) => !i.isAir);

    expect(res.totalEntries).toBe(nonAir.length);
    expect(res.totalQuantity).toBe(nonAir.reduce((s, i) => s + i.quantity, 0));

    const seen = new Set<string>();
    for (const p of res.pages) {
      expect(p.text.length).toBe(p.charCount);
      expect(p.text.length).toBeLessThanOrEqual(300);
      expect(p.exceedsLimit).toBe(false);
      expect(p.text).not.toContain('AIR ×');
      for (const e of p.entries) {
        expect(seen.has(e.blockId)).toBe(false);
        seen.add(e.blockId);
        // Every entry must appear as a complete unbroken line inside page.text
        expect(p.text.split('\n')).toContain(e.line);
      }
      expect(p.totalQuantity).toBe(p.entries.reduce((s, e) => s + e.quantity, 0));
      expect(p.entryCount).toBe(p.entries.length);
    }
    expect(seen.size).toBe(nonAir.length);
  });

  it('respects 200, 250, and 300 character limits accurately', () => {
    for (const limit of [200, 250, 300]) {
      const res = generateBookPages(SAMPLE_ITEMS, {
        ...DEFAULT_BOOK_OPTIONS,
        charLimit: limit,
      });
      expect(res.warnings).toEqual([]);
      expect(res.totalPages).toBeGreaterThan(1);
      for (const p of res.pages) {
        expect(p.charCount).toBeLessThanOrEqual(limit);
      }
    }
  });

  it('applies spacing, namespace, multiplier symbol, header, and uppercase options faithfully', () => {
    const subset = [
      makeItem('minecraft:stone', 'Stone', 1200),
      makeItem('minecraft:oak_planks', 'Oak Planks', 850),
    ];

    const normal = generateBookPages(subset, {
      ...DEFAULT_BOOK_OPTIONS,
      spacing: 'normal',
      showNamespace: false,
      multiplierSymbol: '×',
      showPageTitle: true,
      showPageNumber: true,
      uppercaseNames: true,
    });
    expect(normal.pages[0].text).toBe(
      'PAGE 1\n\nSTONE × 1200\n\nOAK PLANKS × 850'
    );

    const compactNs = generateBookPages(subset, {
      ...DEFAULT_BOOK_OPTIONS,
      spacing: 'compact',
      showNamespace: true,
      multiplierSymbol: 'x',
      showPageTitle: false,
      showPageNumber: false,
      uppercaseNames: false,
    });
    expect(compactNs.pages[0].text).toBe(
      'minecraft:stone x 1200\nminecraft:oak_planks x 850'
    );

    const extra = generateBookPages(subset, {
      ...DEFAULT_BOOK_OPTIONS,
      spacing: 'extra',
      showPageTitle: true,
      showPageNumber: false,
      uppercaseNames: false,
    });
    expect(extra.pages[0].text).toBe(
      'Material List\n\n\nStone × 1200\n\n\nOak Planks × 850'
    );
  });

  it('preserves every active sort mode without altering order', () => {
    const nonAir = SAMPLE_ITEMS.filter((i) => !i.isAir);
    const modes: SortMode[] = [
      'qty-desc',
      'qty-asc',
      'name-asc',
      'name-desc',
      'id-asc',
      'category',
      'stacks-desc',
    ];
    for (const mode of modes) {
      const sorted = sortMaterials(nonAir, mode);
      const book = generateBookPages(sorted, DEFAULT_BOOK_OPTIONS);
      const flattenedIds = book.pages.flatMap((p) => p.entries.map((e) => e.blockId));
      expect(flattenedIds).toEqual(sorted.map((i) => i.blockId));
    }
  });

  it('warns without splitting when a single entry exceeds the selected page limit', () => {
    const huge = [
      makeItem(
        'modid:very_long_descriptive_decorative_building_block_variant_name',
        'Very Long Descriptive Decorative Building Block Variant Name',
        999
      ),
    ];
    const res = generateBookPages(huge, {
      ...DEFAULT_BOOK_OPTIONS,
      charLimit: 50,
    });
    expect(res.totalPages).toBe(1);
    expect(res.pages[0].exceedsLimit).toBe(true);
    expect(res.pages[0].entries.length).toBe(1);
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(res.warnings[0]).toMatch(/exceeds the 50-character limit/i);
  });

  it('warns when custom limit exceeds visible Minecraft book capacity', () => {
    const res = generateBookPages(SAMPLE_ITEMS, {
      ...DEFAULT_BOOK_OPTIONS,
      charLimit: 500,
    });
    expect(res.warnings.some((w) => w.includes('exceeds the recommended visible'))).toBe(
      true
    );
  });
});
