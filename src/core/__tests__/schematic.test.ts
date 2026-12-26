import { describe, expect, it } from 'vitest';
import {
  buildPortalShrineLegacy,
  buildQuartzVillaNbt,
  buildWatchtowerSchem,
} from '../sampleSchematics';
import {
  exportModifiedSchematic,
  parseSchematicFile,
  voxelIndex,
} from '../schematicParser';
import {
  computeMaterials,
  formatCopyText,
  formatCsvReport,
  formatJsonReport,
  sortMaterials,
} from '../materialAnalyzer';
import {
  createPaletteEntry,
  transferBlockStateProperties,
} from '../blockStates';
import { getBlockMeta } from '../blockCatalog';
import { nbt, serializeNbt, TagType } from '../nbt';
import {
  analyzeReplacementRules,
  executeSnapshotReplacements,
} from '../replacementEngine';
import { useSchematicStore } from '../../store/schematicStore';

describe('NBT & Schematic Format Parsing', () => {
  it('parses Sponge .schem v2 watchtower with entities & block entities', () => {
    const sample = buildWatchtowerSchem();
    const parsed = parseSchematicFile(sample.bytes, sample.fileName);

    expect(parsed.metadata.format).toBe('schem');
    expect(parsed.metadata.version).toBe(2);
    expect(parsed.metadata.width).toBe(15);
    expect(parsed.metadata.height).toBe(19);
    expect(parsed.metadata.length).toBe(15);
    expect(parsed.metadata.entityCount).toBe(1);
    expect(parsed.metadata.blockEntityCount).toBe(1);
    expect(parsed.blocks.length).toBe(15 * 19 * 15);
  });

  it('parses Minecraft Structure .nbt villa accurately', () => {
    const sample = buildQuartzVillaNbt();
    const parsed = parseSchematicFile(sample.bytes, sample.fileName);

    expect(parsed.metadata.format).toBe('nbt');
    expect(parsed.metadata.width).toBe(14);
    expect(parsed.metadata.height).toBe(9);
    expect(parsed.metadata.length).toBe(12);
    expect(parsed.blocks.length).toBe(14 * 9 * 12);
  });

  it('parses Legacy MCEdit .schematic shrine accurately', () => {
    const sample = buildPortalShrineLegacy();
    const parsed = parseSchematicFile(sample.bytes, sample.fileName);

    expect(parsed.metadata.format).toBe('schematic');
    expect(parsed.metadata.width).toBe(11);
    expect(parsed.metadata.height).toBe(11);
    expect(parsed.metadata.length).toBe(11);
    const stats = computeMaterials(parsed.blocks, parsed.palette);
    const obs = stats.materials.find((m) => m.blockId === 'minecraft:obsidian');
    expect(obs?.quantity).toBe(18);
  });

  it('parses and round-trips Sponge .schem v3 format', () => {
    // Minimal genuine Sponge v3 compound
    const blockData = new Int8Array([1, 2, 0, 1, 0, 0, 0, 0]);
    const inner = nbt.compound([
      ['Version', nbt.int(3)],
      ['DataVersion', nbt.int(3700)],
      ['Width', nbt.short(2)],
      ['Height', nbt.short(2)],
      ['Length', nbt.short(2)],
      [
        'Blocks',
        nbt.compound([
          [
            'Palette',
            nbt.compound([
              ['minecraft:air', nbt.int(0)],
              ['minecraft:obsidian', nbt.int(1)],
              ['minecraft:stone', nbt.int(2)],
            ]),
          ],
          ['Data', nbt.byteArray(blockData)],
          ['BlockEntities', nbt.list(TagType.Compound, [])],
        ]),
      ],
    ]);
    const bytes = serializeNbt(
      { name: '', value: nbt.compound([['Schematic', inner]]), compression: 'gzip' },
      'gzip'
    );

    const parsed = parseSchematicFile(bytes, 'test_v3.schem');
    expect(parsed.metadata.format).toBe('schem');
    expect(parsed.metadata.version).toBe(3);

    const stats = computeMaterials(parsed.blocks, parsed.palette);
    expect(stats.materials.find((m) => m.blockId === 'minecraft:obsidian')?.quantity).toBe(2);
    expect(stats.materials.find((m) => m.blockId === 'minecraft:stone')?.quantity).toBe(1);

    // Export and re-parse removing obsidian only
    const edited = new Uint32Array(parsed.blocks);
    for (let i = 0; i < edited.length; i++) {
      if (parsed.palette[edited[i]].blockId === 'minecraft:obsidian') {
        edited[i] = parsed.airPaletteIndex;
      }
    }
    const exported = exportModifiedSchematic(
      bytes,
      'test_v3.schem',
      edited,
      parsed.palette,
      parsed.blocks
    );
    expect(exported.validated).toBe(true);
    const reParsed = parseSchematicFile(exported.bytes, exported.fileName);
    const reStats = computeMaterials(reParsed.blocks, reParsed.palette);
    expect(reStats.materials.find((m) => m.blockId === 'minecraft:obsidian')).toBeUndefined();
    expect(reStats.materials.find((m) => m.blockId === 'minecraft:stone')?.quantity).toBe(1);
  });

  it('rejects empty and corrupted files with meaningful error messages', () => {
    expect(() => parseSchematicFile(new Uint8Array(0), 'empty.schem')).toThrow(/empty/i);
    expect(() =>
      parseSchematicFile(new Uint8Array([0x01, 0x02, 0x03, 0x04]), 'bad.schem')
    ).toThrow();
  });
});

describe('Block Removal, Replacement & State Preservation', () => {
  it('removes ONLY obsidian while leaving every other block identical & preserves dimensions', () => {
    const sample = buildWatchtowerSchem();
    const parsed = parseSchematicFile(sample.bytes, sample.fileName);
    const before = computeMaterials(parsed.blocks, parsed.palette);
    const obsidianBefore = before.materials.find((m) => m.blockId === 'minecraft:obsidian')!;
    const stoneBricksBefore = before.materials.find(
      (m) => m.blockId === 'minecraft:stone_bricks'
    )!;
    expect(obsidianBefore.quantity).toBeGreaterThan(0);

    const edited = new Uint32Array(parsed.blocks);
    for (let i = 0; i < edited.length; i++) {
      if (parsed.palette[edited[i]].blockId === 'minecraft:obsidian') {
        edited[i] = parsed.airPaletteIndex;
      }
    }

    const exported = exportModifiedSchematic(
      sample.bytes,
      sample.fileName,
      edited,
      parsed.palette,
      parsed.blocks
    );
    expect(exported.validated).toBe(true);

    const reParsed = parseSchematicFile(exported.bytes, exported.fileName);
    expect(reParsed.metadata.width).toBe(parsed.metadata.width);
    expect(reParsed.metadata.height).toBe(parsed.metadata.height);
    expect(reParsed.metadata.length).toBe(parsed.metadata.length);

    const after = computeMaterials(reParsed.blocks, reParsed.palette);
    expect(after.materials.find((m) => m.blockId === 'minecraft:obsidian')).toBeUndefined();
    expect(after.materials.find((m) => m.blockId === 'minecraft:stone_bricks')?.quantity).toBe(
      stoneBricksBefore.quantity
    );
    expect(after.nonAirBlocks).toBe(before.nonAirBlocks - obsidianBefore.quantity);
    expect(after.airBlocks).toBe(before.airBlocks + obsidianBefore.quantity);
  });

  it('replaces snow_block with white_wool accurately in .nbt structure and round-trips', () => {
    const sample = buildQuartzVillaNbt();
    const parsed = parseSchematicFile(sample.bytes, sample.fileName);
    const before = computeMaterials(parsed.blocks, parsed.palette);
    const snowQty = before.materials.find((m) => m.blockId === 'minecraft:snow_block')!.quantity;
    expect(snowQty).toBeGreaterThan(0);

    const editedPalette = [...parsed.palette];
    const woolPid = editedPalette.length;
    editedPalette.push(createPaletteEntry('minecraft:white_wool'));
    const edited = new Uint32Array(parsed.blocks);
    for (let i = 0; i < edited.length; i++) {
      if (editedPalette[edited[i]].blockId === 'minecraft:snow_block') {
        edited[i] = woolPid;
      }
    }

    const exported = exportModifiedSchematic(
      sample.bytes,
      sample.fileName,
      edited,
      editedPalette,
      parsed.blocks
    );
    expect(exported.validated).toBe(true);

    const reParsed = parseSchematicFile(exported.bytes, exported.fileName);
    const after = computeMaterials(reParsed.blocks, reParsed.palette);
    expect(after.materials.find((m) => m.blockId === 'minecraft:snow_block')).toBeUndefined();
    expect(after.materials.find((m) => m.blockId === 'minecraft:white_wool')?.quantity).toBe(
      snowQty
    );
    // Exact coordinate check: dimensions preserved
    expect(reParsed.metadata.width).toBe(14);
    expect(reParsed.metadata.height).toBe(9);
    expect(reParsed.metadata.length).toBe(12);
    // Ensure voxel at (2,5,1) is now white_wool
    const idx = voxelIndex(2, 5, 1, 14, 12);
    expect(reParsed.palette[reParsed.blocks[idx]].blockId).toBe('minecraft:white_wool');
  });

  it('replaces snow_block with white_wool in legacy .schematic and round-trips cleanly', () => {
    const sample = buildPortalShrineLegacy();
    const parsed = parseSchematicFile(sample.bytes, sample.fileName);
    const before = computeMaterials(parsed.blocks, parsed.palette);
    const snowBefore = before.materials.find((m) => m.blockId === 'minecraft:snow_block')!.quantity;
    const woolBefore =
      before.materials.find((m) => m.blockId === 'minecraft:white_wool')?.quantity ?? 0;

    const editedPalette = [...parsed.palette];
    const woolPid = editedPalette.length;
    editedPalette.push(createPaletteEntry('minecraft:white_wool'));
    const edited = new Uint32Array(parsed.blocks);
    for (let i = 0; i < edited.length; i++) {
      if (editedPalette[edited[i]].blockId === 'minecraft:snow_block') {
        edited[i] = woolPid;
      }
    }

    const exported = exportModifiedSchematic(
      sample.bytes,
      sample.fileName,
      edited,
      editedPalette,
      parsed.blocks
    );
    const reParsed = parseSchematicFile(exported.bytes, exported.fileName);
    const after = computeMaterials(reParsed.blocks, reParsed.palette);
    expect(after.materials.find((m) => m.blockId === 'minecraft:snow_block')).toBeUndefined();
    expect(after.materials.find((m) => m.blockId === 'minecraft:white_wool')?.quantity).toBe(
      woolBefore + snowBefore
    );
  });

  it('preserves compatible block states and reports dropped incompatible properties', () => {
    const kept = transferBlockStateProperties(
      { facing: 'north', half: 'top', waterlogged: 'true' },
      'minecraft:spruce_stairs',
      true
    );
    expect(kept.properties).toEqual({ facing: 'north', half: 'top', waterlogged: 'true' });
    expect(kept.droppedKeys).toEqual([]);

    const dropped = transferBlockStateProperties(
      { facing: 'north', half: 'top' },
      'minecraft:stone',
      true
    );
    expect(dropped.properties).toEqual({});
    expect(dropped.droppedKeys).toEqual(['facing', 'half']);
  });
});

describe('Material Analyzer, Stacks, Sorting & Categories', () => {
  it('computes exact stack counts with floor(qty/64) and qty%64', () => {
    const palette = [
      createPaletteEntry('minecraft:stone'),
      createPaletteEntry('minecraft:oak_planks'),
      createPaletteEntry('minecraft:glass'),
      createPaletteEntry('minecraft:dirt'),
    ];
    const blocks = new Uint32Array(1200 + 850 + 320 + 100);
    blocks.fill(0, 0, 1200);
    blocks.fill(1, 1200, 1200 + 850);
    blocks.fill(2, 1200 + 850, 1200 + 850 + 320);
    blocks.fill(3, 1200 + 850 + 320);

    const stats = computeMaterials(blocks, palette, 64);
    const stone = stats.materials.find((m) => m.blockId === 'minecraft:stone')!;
    const planks = stats.materials.find((m) => m.blockId === 'minecraft:oak_planks')!;
    const glass = stats.materials.find((m) => m.blockId === 'minecraft:glass')!;
    const dirt = stats.materials.find((m) => m.blockId === 'minecraft:dirt')!;

    expect(stone.stacks).toBe(18);
    expect(stone.remaining).toBe(48);
    expect(planks.stacks).toBe(13);
    expect(planks.remaining).toBe(18);
    expect(glass.stacks).toBe(5);
    expect(glass.remaining).toBe(0);
    expect(dirt.stacks).toBe(1);
    expect(dirt.remaining).toBe(36);

    const copyTxt = formatCopyText(stats.materials);
    expect(copyTxt).toContain('STONE x1200');
    expect(copyTxt).toContain('OAK_PLANKS x850');
    expect(copyTxt).toContain('GLASS x320');
    expect(copyTxt).toContain('DIRT x100');

    expect(formatCsvReport(stats.materials, 64)).toContain('Stone,minecraft:stone');
    expect(JSON.parse(formatJsonReport(stats.materials, 'test', 64)).uniqueBlockTypes).toBe(4);
  });

  it('sorts correctly across all 8 modes', () => {
    const sample = buildWatchtowerSchem();
    const parsed = parseSchematicFile(sample.bytes, sample.fileName);
    const stats = computeMaterials(parsed.blocks, parsed.palette);
    const items = stats.materials.filter((m) => !m.isAir);

    const qtyDesc = sortMaterials(items, 'qty-desc');
    expect(qtyDesc[0].quantity).toBeGreaterThanOrEqual(qtyDesc[qtyDesc.length - 1].quantity);

    const qtyAsc = sortMaterials(items, 'qty-asc');
    expect(qtyAsc[0].quantity).toBeLessThanOrEqual(qtyAsc[qtyAsc.length - 1].quantity);

    const nameAsc = sortMaterials(items, 'name-asc');
    expect(nameAsc[0].name.localeCompare(nameAsc[1].name)).toBeLessThanOrEqual(0);

    const nameDesc = sortMaterials(items, 'name-desc');
    expect(nameDesc[0].name.localeCompare(nameDesc[1].name)).toBeGreaterThanOrEqual(0);

    const idAsc = sortMaterials(items, 'id-asc');
    expect(idAsc[0].blockId.localeCompare(idAsc[1].blockId)).toBeLessThanOrEqual(0);

    const byCat = sortMaterials(items, 'category');
    expect(byCat[0].category.localeCompare(byCat[byCat.length - 1].category)).toBeLessThanOrEqual(
      0
    );

    const stacksDesc = sortMaterials(items, 'stacks-desc');
    expect(stacksDesc[0].stacks).toBeGreaterThanOrEqual(stacksDesc[stacksDesc.length - 1].stacks);

    const pctDesc = sortMaterials(items, 'pct-desc');
    expect(pctDesc[0].percentage).toBeGreaterThanOrEqual(pctDesc[pctDesc.length - 1].percentage);
  });

  it('classifies unknown modded blocks strictly into Other', () => {
    expect(getBlockMeta('mymod:mystery_flux_block').category).toBe('Other');
    expect(getBlockMeta('minecraft:obsidian').category).toBe('Nether Blocks');
    expect(getBlockMeta('minecraft:oak_planks').category).toBe('Wood & Planks');
    expect(getBlockMeta('minecraft:white_wool').category).toBe('Wool & Colored Blocks');
    expect(getBlockMeta('minecraft:glass').category).toBe('Glass & Transparent Blocks');
    expect(getBlockMeta('minecraft:purpur_block').category).toBe('End Blocks');
  });
});

describe('Store Undo / Redo & Multi-Block Removal', () => {
  it('supports removing multiple block types, replacing, undo, redo, and reset', () => {
    const sample = buildWatchtowerSchem();
    const parsed = parseSchematicFile(sample.bytes, sample.fileName);
    const origStats = computeMaterials(parsed.blocks, parsed.palette, 64);

    useSchematicStore.setState({
      schematic: parsed,
      currentBlocks: new Uint32Array(parsed.blocks),
      currentPalette: parsed.palette.map((p) => ({ ...p, properties: { ...p.properties } })),
      stats: origStats,
      originalStats: origStats,
      history: [],
      redoStack: [],
      removedCountTotal: 0,
      replacedCountTotal: 0,
    });

    const obsBefore = origStats.materials.find((m) => m.blockId === 'minecraft:obsidian')!.quantity;
    const dirtBefore = origStats.materials.find((m) => m.blockId === 'minecraft:dirt')!.quantity;
    const snowBefore = origStats.materials.find((m) => m.blockId === 'minecraft:snow_block')!.quantity;

    // 1. Multi-block removal: obsidian + dirt
    const removed = useSchematicStore
      .getState()
      .removeBlockTypes(['minecraft:obsidian', 'minecraft:dirt']);
    expect(removed).toBe(obsBefore + dirtBefore);
    expect(useSchematicStore.getState().removedCountTotal).toBe(obsBefore + dirtBefore);

    // 2. Replace snow_block -> white_wool
    const rep = useSchematicStore.getState().applyReplacements([
      {
        sourceBlockId: 'minecraft:snow_block',
        targetBlockId: 'minecraft:white_wool',
        preserveStates: true,
      },
    ]);
    expect(rep.totalReplaced).toBe(snowBefore);
    expect(
      useSchematicStore
        .getState()
        .stats!.materials.find((m) => m.blockId === 'minecraft:white_wool')?.quantity
    ).toBe(snowBefore);

    // 3. Undo replacement
    useSchematicStore.getState().undo();
    expect(
      useSchematicStore
        .getState()
        .stats!.materials.find((m) => m.blockId === 'minecraft:snow_block')?.quantity
    ).toBe(snowBefore);
    expect(
      useSchematicStore
        .getState()
        .stats!.materials.find((m) => m.blockId === 'minecraft:white_wool')
    ).toBeUndefined();

    // 4. Undo removal
    useSchematicStore.getState().undo();
    expect(useSchematicStore.getState().stats!.nonAirBlocks).toBe(origStats.nonAirBlocks);

    // 5. Redo removal & replacement
    useSchematicStore.getState().redo();
    useSchematicStore.getState().redo();
    expect(useSchematicStore.getState().stats!.nonAirBlocks).toBe(
      origStats.nonAirBlocks - (obsBefore + dirtBefore)
    );
    expect(
      useSchematicStore
        .getState()
        .stats!.materials.find((m) => m.blockId === 'minecraft:white_wool')?.quantity
    ).toBe(snowBefore);

    // 6. Reset to original
    useSchematicStore.getState().resetToOriginal();
    expect(useSchematicStore.getState().stats!.nonAirBlocks).toBe(origStats.nonAirBlocks);
    expect(useSchematicStore.getState().history.length).toBe(0);
  });
});

describe('Snapshot Bulk Replacement Engine & Large Schematics', () => {
  it('replaces all obsidian with black_wool and merges quantities accurately', () => {
    const palette = [
      createPaletteEntry('minecraft:air'),
      createPaletteEntry('minecraft:obsidian'),
      createPaletteEntry('minecraft:black_wool'),
      createPaletteEntry('minecraft:stone'),
      createPaletteEntry('minecraft:glass'),
    ];
    const blocks = new Uint32Array(1500 + 200 + 800 + 100);
    blocks.fill(1, 0, 1500); // 1500 obsidian
    blocks.fill(2, 1500, 1700); // 200 black_wool
    blocks.fill(3, 1700, 2500); // 800 stone
    blocks.fill(4, 2500, 2600); // 100 glass

    const beforeStats = computeMaterials(blocks, palette, 64);
    const preview = analyzeReplacementRules(
      [
        {
          id: 'r1',
          sourceBlockId: 'minecraft:obsidian',
          targetBlockId: 'minecraft:black_wool',
          preserveStates: true,
        },
      ],
      beforeStats,
      palette,
      'schem'
    );
    expect(preview.totalAffectedBlocks).toBe(1500);
    expect(preview.hasBlockingConflict).toBe(false);
    expect(preview.summaryLines.find((l) => l.blockId === 'minecraft:obsidian')?.after).toBe(0);
    expect(preview.summaryLines.find((l) => l.blockId === 'minecraft:black_wool')?.after).toBe(
      1700
    );

    const res = executeSnapshotReplacements(
      blocks,
      palette,
      [
        {
          sourceBlockId: 'minecraft:obsidian',
          targetBlockId: 'minecraft:black_wool',
          preserveStates: true,
        },
      ],
      'schem'
    );
    expect(res.affectedCount).toBe(1500);
    const afterStats = computeMaterials(res.nextBlocks, res.nextPalette, 64);
    expect(afterStats.materials.find((m) => m.blockId === 'minecraft:obsidian')).toBeUndefined();
    expect(
      afterStats.materials.find((m) => m.blockId === 'minecraft:black_wool')?.quantity
    ).toBe(1700);
    expect(afterStats.materials.find((m) => m.blockId === 'minecraft:stone')?.quantity).toBe(800);
    expect(afterStats.materials.find((m) => m.blockId === 'minecraft:glass')?.quantity).toBe(100);
  });

  it('prevents cascading replacements across multiple rules (atomic snapshot)', () => {
    const palette = [
      createPaletteEntry('minecraft:stone'),
      createPaletteEntry('minecraft:cobblestone'),
      createPaletteEntry('minecraft:dirt'),
      createPaletteEntry('minecraft:glass'),
    ];
    const blocks = new Uint32Array(100 + 200 + 50 + 30);
    blocks.fill(0, 0, 100); // 100 stone -> should become cobblestone (NOT dirt!)
    blocks.fill(1, 100, 300); // 200 cobblestone -> should become dirt
    blocks.fill(2, 300, 350); // 50 dirt -> untouched
    blocks.fill(3, 350, 380); // 30 glass -> untouched

    const stats = computeMaterials(blocks, palette);
    const preview = analyzeReplacementRules(
      [
        {
          id: 'r1',
          sourceBlockId: 'minecraft:stone',
          targetBlockId: 'minecraft:cobblestone',
          preserveStates: true,
        },
        {
          id: 'r2',
          sourceBlockId: 'minecraft:cobblestone',
          targetBlockId: 'minecraft:dirt',
          preserveStates: true,
        },
      ],
      stats,
      palette,
      'schem'
    );
    expect(preview.hasBlockingConflict).toBe(false);
    expect(preview.cascadePairs.length).toBe(1);
    expect(preview.totalAffectedBlocks).toBe(300);

    const res = executeSnapshotReplacements(
      blocks,
      palette,
      [
        {
          sourceBlockId: 'minecraft:stone',
          targetBlockId: 'minecraft:cobblestone',
          preserveStates: true,
        },
        {
          sourceBlockId: 'minecraft:cobblestone',
          targetBlockId: 'minecraft:dirt',
          preserveStates: true,
        },
      ],
      'schem'
    );
    const after = computeMaterials(res.nextBlocks, res.nextPalette);
    expect(after.materials.find((m) => m.blockId === 'minecraft:stone')).toBeUndefined();
    expect(after.materials.find((m) => m.blockId === 'minecraft:cobblestone')?.quantity).toBe(
      100
    );
    expect(after.materials.find((m) => m.blockId === 'minecraft:dirt')?.quantity).toBe(250);
    expect(after.materials.find((m) => m.blockId === 'minecraft:glass')?.quantity).toBe(30);
  });

  it('detects and blocks conflicting duplicate source rules', () => {
    const palette = [createPaletteEntry('minecraft:obsidian')];
    const blocks = new Uint32Array(25);
    const stats = computeMaterials(blocks, palette);

    const preview = analyzeReplacementRules(
      [
        {
          id: 'r1',
          sourceBlockId: 'minecraft:obsidian',
          targetBlockId: 'minecraft:black_wool',
          preserveStates: true,
        },
        {
          id: 'r2',
          sourceBlockId: 'minecraft:obsidian',
          targetBlockId: 'minecraft:stone',
          preserveStates: true,
        },
      ],
      stats,
      palette,
      'schem'
    );
    expect(preview.hasBlockingConflict).toBe(true);
    expect(preview.conflictSources).toEqual(['minecraft:obsidian']);

    expect(() =>
      executeSnapshotReplacements(
        blocks,
        palette,
        [
          {
            sourceBlockId: 'minecraft:obsidian',
            targetBlockId: 'minecraft:black_wool',
            preserveStates: true,
          },
          {
            sourceBlockId: 'minecraft:obsidian',
            targetBlockId: 'minecraft:stone',
            preserveStates: true,
          },
        ],
        'schem'
      )
    ).toThrow(/conflicting duplicate/i);
  });

  it('handles a large 64x32x64 (131,072 voxel) schematic bulk replace and round-trip export', () => {
    const W = 64;
    const H = 32;
    const L = 64;
    const total = W * H * L;
    const data = new Int8Array(total);
    let obsCount = 0;
    let stoneCount = 0;
    let snowCount = 0;

    for (let i = 0; i < total; i++) {
      if (i % 17 === 0) {
        data[i] = 1; // obsidian
        obsCount++;
      } else if (i % 13 === 0) {
        data[i] = 2; // snow_block
        snowCount++;
      } else if (i % 5 === 0) {
        data[i] = 3; // stone
        stoneCount++;
      } else {
        data[i] = 0; // air
      }
    }

    const root = nbt.compound([
      ['Version', nbt.int(2)],
      ['DataVersion', nbt.int(3700)],
      ['Width', nbt.short(W)],
      ['Height', nbt.short(H)],
      ['Length', nbt.short(L)],
      ['PaletteMax', nbt.int(4)],
      [
        'Palette',
        nbt.compound([
          ['minecraft:air', nbt.int(0)],
          ['minecraft:obsidian', nbt.int(1)],
          ['minecraft:snow_block', nbt.int(2)],
          ['minecraft:stone', nbt.int(3)],
        ]),
      ],
      ['BlockData', nbt.byteArray(data)],
    ]);
    const origBytes = serializeNbt({ name: 'Schematic', value: root, compression: 'gzip' }, 'gzip');
    const parsed = parseSchematicFile(origBytes, 'large_mega_build.schem');

    expect(parsed.blocks.length).toBe(total);

    const res = executeSnapshotReplacements(
      parsed.blocks,
      parsed.palette,
      [
        {
          sourceBlockId: 'minecraft:obsidian',
          targetBlockId: 'minecraft:black_wool',
          preserveStates: true,
        },
        {
          sourceBlockId: 'minecraft:snow_block',
          targetBlockId: 'minecraft:white_wool',
          preserveStates: true,
        },
      ],
      'schem'
    );
    expect(res.affectedCount).toBe(obsCount + snowCount);

    const exported = exportModifiedSchematic(
      origBytes,
      'large_mega_build.schem',
      res.nextBlocks,
      res.nextPalette,
      parsed.blocks
    );
    expect(exported.validated).toBe(true);

    const reParsed = parseSchematicFile(exported.bytes, exported.fileName);
    expect(reParsed.metadata.width).toBe(W);
    expect(reParsed.metadata.height).toBe(H);
    expect(reParsed.metadata.length).toBe(L);

    const after = computeMaterials(reParsed.blocks, reParsed.palette, 64);
    expect(after.materials.find((m) => m.blockId === 'minecraft:obsidian')).toBeUndefined();
    expect(after.materials.find((m) => m.blockId === 'minecraft:snow_block')).toBeUndefined();
    expect(after.materials.find((m) => m.blockId === 'minecraft:black_wool')?.quantity).toBe(
      obsCount
    );
    expect(after.materials.find((m) => m.blockId === 'minecraft:white_wool')?.quantity).toBe(
      snowCount
    );
    expect(after.materials.find((m) => m.blockId === 'minecraft:stone')?.quantity).toBe(
      stoneCount
    );
  });
});
