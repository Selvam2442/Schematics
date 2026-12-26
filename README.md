# Schematics

# SchemCraft — Minecraft Schematic Editor & Material Analyzer

A complete, 100% browser-based Minecraft schematic editor and material analyzer supporting `.schem` (Sponge v1/v2/v3), `.nbt` (Minecraft Structure NBT), and `.schematic` (Legacy MCEdit/Alpha).

All parsing, 3D rendering, block editing, material counting, and export validation run locally in the browser using Web Workers — zero files are uploaded to external servers.

## Features

- **Multi-Format Parser & Lossless Exporter**: Format-specific big-endian NBT codec with gzip/zlib auto-detection for Sponge `.schem` (v1, v2, v3), Structure `.nbt`, and Legacy `.schematic`. Preserves dimensions, coordinates, entities, block entities, and untouched metadata.
- **Interactive 3D Preview (Three.js)**: Instanced voxel rendering with 6-face occlusion culling, procedural pixel-grain texture, camera presets (Isometric, Front, Side, Top, Reset), grid & block outline toggles, layer range slider & per-layer show/hide, click-to-inspect raycasting (X, Y, Z + block states), and Before/After preview modes.
- **Universal Block Remover**: Detects every block type present in the schematic with search, multi-select, Select All / Deselect All, 3D highlight, confirmation modal, and undo/redo.
- **Block Replacement Studio**: Multi-rule block replacement queue with searchable targets, custom `minecraft:<id>` support, compatible block state preservation, and pre-apply warnings.
- **Advanced Material Analyzer**: Exact counts derived directly from voxel data, accurate `floor(qty / stackSize)` stacks & `qty % stackSize` remaining items, 8 sorting modes, 11 automatic categories (with strict `Other` fallback), multi-filter controls, compact/detailed views, copy-ready output (`STONE x1200`), and TXT / CSV / JSON downloads.
- **Built-in Sample Schematics**: Real gzipped binary `.schem`, `.nbt`, and `.schematic` samples generated and parsed live through the same pipeline.
- **Safety & History**: Non-mutating original snapshot, compact diff-based undo/redo, reset confirmation, automatic re-parse validation on every export, and local export history.

## Development

```bash
npm install
npm run dev
npm test
npm run build
```

## Tech Stack

- React 19 + TypeScript + Vite 6
- Tailwind CSS v4
- Three.js (`InstancedMesh` + `OrbitControls`)
- Zustand
- `pako` (gzip/zlib)
- Custom lossless NBT binary codec in Web Workers
- Vitest
