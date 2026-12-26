import { useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Box,
  CheckCircle2,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FileText,
  Filter,
  History,
  Info,
  Layers,
  ListChecks,
  Redo2,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { AccordionSection } from '../components/AccordionSection';
import { BlockRemoverPanel } from '../components/BlockRemoverPanel';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  MaterialFilterControlsPanel,
  MaterialTablePanel,
  SORT_OPTIONS,
} from '../components/MaterialPanels';
import { MinecraftBookExportPanel } from '../components/MinecraftBookExport';
import { MultiRuleReplacerPanel } from '../components/MultiRuleReplacerPanel';
import { QuickBulkReplacerPanel } from '../components/QuickBulkReplacerPanel';
import { SchematicViewer3D } from '../components/SchematicViewer3D';
import { formatFileSize, UploadZone } from '../components/UploadZone';
import {
  formatCsvReport,
  formatJsonReport,
  formatTxtReport,
} from '../core/materialAnalyzer';
import { useSchematicStore } from '../store/schematicStore';

const ALL_SECTION_IDS = [
  'info',
  'preview',
  'remover',
  'replacer',
  'multi-rules',
  'materials',
  'filters',
  'export',
] as const;

export function DashboardView() {
  const schematic = useSchematicStore((s) => s.schematic);
  const stats = useSchematicStore((s) => s.stats);
  const history = useSchematicStore((s) => s.history);
  const redoStack = useSchematicStore((s) => s.redoStack);
  const removedCountTotal = useSchematicStore((s) => s.removedCountTotal);
  const replacedCountTotal = useSchematicStore((s) => s.replacedCountTotal);
  const undo = useSchematicStore((s) => s.undo);
  const redo = useSchematicStore((s) => s.redo);
  const resetToOriginal = useSchematicStore((s) => s.resetToOriginal);
  const exportModified = useSchematicStore((s) => s.exportModified);
  const downloadOriginal = useSchematicStore((s) => s.downloadOriginal);
  const downloadTextFile = useSchematicStore((s) => s.downloadTextFile);
  const exportHistory = useSchematicStore((s) => s.exportHistory);
  const settings = useSchematicStore((s) => s.settings);
  const materialFilters = useSchematicStore((s) => s.materialFilters);

  // Clean default: Preview + Block Replacer + Export open so users immediately see the main workflow without scrolling forever
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    info: false,
    preview: true,
    remover: false,
    replacer: true,
    'multi-rules': false,
    materials: false,
    filters: false,
    export: false,
  });
  const [confirmReset, setConfirmReset] = useState(false);
  const [bookExportOpen, setBookExportOpen] = useState(false);

  const toggleSection = (id: string) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openOnlyOrFocus = (id: string) => {
    setOpenSections((prev) => ({ ...prev, [id]: true }));
    setTimeout(() => {
      document.getElementById(`section-${id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 60);
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    ALL_SECTION_IDS.forEach((id) => (next[id] = true));
    setOpenSections(next);
  };

  const collapseAll = () => {
    const next: Record<string, boolean> = {};
    ALL_SECTION_IDS.forEach((id) => (next[id] = false));
    setOpenSections(next);
  };

  // Empty State (Upload first)
  if (!schematic || !stats) {
    return (
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-gradient-to-br from-[#0e1522] via-[#0b1019] to-[#0a1a17] p-8 sm:p-10">
          <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-cyan-500/10 blur-3xl" />
          <div className="relative max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              100% Local Browser Processing · No Server Uploads
            </span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              Minecraft Schematic Editor{' '}
              <span className="bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">
                &amp; Material Analyzer
              </span>
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
              Upload <span className="font-mono text-emerald-300">.schem</span>,{' '}
              <span className="font-mono text-cyan-300">.nbt</span>, or{' '}
              <span className="font-mono text-amber-300">.schematic</span> files to preview in 3D,
              bulk-replace any block type in one click, run atomic multi-rule edits, inspect exact
              stacks, and export verified lossless schematics.
            </p>
          </div>
        </div>

        <UploadZone />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Box,
              color: 'text-emerald-400',
              title: 'Interactive 3D Preview',
              desc: 'Instanced voxel engine, occlusion culling, layer slices & click inspector.',
            },
            {
              icon: ArrowLeftRight,
              color: 'text-cyan-400',
              title: 'One-Click Bulk Replace',
              desc: 'Swap all Obsidian → Black Wool or run multi-rule atomic snapshot edits.',
            },
            {
              icon: Trash2,
              color: 'text-rose-400',
              title: 'Universal Block Remover',
              desc: 'Remove single or multiple detected block types cleanly to air.',
            },
            {
              icon: ListChecks,
              color: 'text-amber-400',
              title: 'Collapsible Workspace',
              desc: 'Clean accordion interface keeping all tools one click away.',
            },
          ].map((f) => (
            <div
              key={f.title}
              className="rounded-xl border border-slate-800/80 bg-[#0d121b] p-4"
            >
              <f.icon className={`mb-2.5 h-5 w-5 ${f.color}`} />
              <h3 className="text-sm font-semibold text-white">{f.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const { metadata } = schematic;
  const baseName = schematic.fileName.replace(/\.(schem|nbt|schematic)$/i, '');
  const activeSortLabel =
    SORT_OPTIONS.find((o) => o.value === materialFilters.sortMode)?.label ?? 'Largest First';
  const openCount = ALL_SECTION_IDS.filter((id) => openSections[id]).length;
  const lastExport = exportHistory.find((e) => e.originalFileName === schematic.fileName);

  const workflowSteps = [
    { label: 'Schematic', id: 'info', done: true },
    { label: 'Preview 3D', id: 'preview', done: true },
    { label: 'Replace / Remove', id: 'replacer', done: history.length > 0 },
    { label: 'Check Materials', id: 'materials', done: openSections.materials },
    { label: 'Download', id: 'export', done: Boolean(lastExport) },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      {/* Compact Sticky Workspace Summary & Workflow Bar */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#0d121b] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <FileCode2 className="h-4 w-4 text-emerald-400" />
              <h2 className="truncate text-base font-bold text-white">
                {schematic.fileName}
              </h2>
              <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                {metadata.formatLabel}
              </span>
              <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                {metadata.width}×{metadata.height}×{metadata.length}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400">
              <span>
                <b className="font-mono text-emerald-300">
                  {stats.nonAirBlocks.toLocaleString()}
                </b>{' '}
                blocks
              </span>
              <span>
                <b className="font-mono text-cyan-300">{stats.uniqueNonAirTypes}</b> types
              </span>
              <span>
                <b className="font-mono text-amber-300">
                  {stats.totalStacks.toLocaleString()}
                </b>{' '}
                stacks
              </span>
              {removedCountTotal > 0 && (
                <span className="text-rose-400">
                  −{removedCountTotal.toLocaleString()} removed
                </span>
              )}
              {replacedCountTotal > 0 && (
                <span className="text-cyan-400">
                  ↻{replacedCountTotal.toLocaleString()} replaced
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={undo}
              disabled={history.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-35"
            >
              <Undo2 className="h-3.5 w-3.5" /> Undo ({history.length})
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={redoStack.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-35"
            >
              <Redo2 className="h-3.5 w-3.5" /> Redo
            </button>
            <button
              type="button"
              onClick={exportModified}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-lg shadow-emerald-950/40 hover:from-emerald-500 hover:to-cyan-500"
            >
              <Download className="h-3.5 w-3.5" /> Download Modified
            </button>
          </div>
        </div>

        {/* Guided Workflow Strip + Expand/Collapse Controls */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
          <div className="flex flex-wrap items-center gap-1">
            {workflowSteps.map((step, i) => (
              <div key={step.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openOnlyOrFocus(step.id)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    openSections[step.id]
                      ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                      : step.done
                        ? 'bg-slate-800/80 text-slate-200 hover:bg-slate-800'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                  }`}
                >
                  {step.done && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                  {step.label}
                </button>
                {i < workflowSteps.length - 1 && (
                  <span className="text-[10px] text-slate-600">→</span>
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span className="text-slate-500">
              {openCount}/{ALL_SECTION_IDS.length} open
            </span>
            <button
              type="button"
              onClick={expandAll}
              className="rounded-md border border-slate-800 px-2 py-0.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              Expand All
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="rounded-md border border-slate-800 px-2 py-0.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              Collapse All
            </button>
          </div>
        </div>
      </div>

      {/* 1. Schematic Information */}
      <AccordionSection
        id="info"
        title="1. Schematic Information"
        icon={Info}
        iconColor="text-sky-400"
        isOpen={openSections.info}
        onToggle={toggleSection}
        summary={`${schematic.fileName} · ${formatFileSize(schematic.fileSize)} · ${metadata.width}×${metadata.height}×${metadata.length} · ${stats.nonAirBlocks.toLocaleString()} non-air blocks`}
        badge={
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
            {metadata.formatLabel}
          </span>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-[11px] text-slate-400">Dimensions (W × H × L)</p>
              <p className="mt-0.5 font-mono text-base font-bold text-white">
                {metadata.width} × {metadata.height} × {metadata.length}
              </p>
              <p className="text-[10px] text-slate-500">
                Volume: {stats.totalBlocks.toLocaleString()} voxels
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-[11px] text-slate-400">Active / Air Blocks</p>
              <p className="mt-0.5 font-mono text-base font-bold text-emerald-300">
                {stats.nonAirBlocks.toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500">
                Air: {stats.airBlocks.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-[11px] text-slate-400">Unique Types &amp; Stacks</p>
              <p className="mt-0.5 font-mono text-base font-bold text-cyan-300">
                {stats.uniqueNonAirTypes} types
              </p>
              <p className="text-[10px] text-slate-500">
                {stats.totalStacks.toLocaleString()} stacks + {stats.totalRemaining} rem (÷
                {settings.stackSize})
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-[11px] text-slate-400">Metadata &amp; Compression</p>
              <p className="mt-0.5 font-mono text-base font-bold text-amber-300">
                {metadata.compression.toUpperCase()}
                {metadata.dataVersion ? ` · DV ${metadata.dataVersion}` : ''}
              </p>
              <p className="text-[10px] text-slate-500">
                Entities: {metadata.entityCount} · Block Entities: {metadata.blockEntityCount}
              </p>
            </div>
          </div>

          {metadata.notes.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              {metadata.notes.map((n, i) => (
                <p key={i}>• {n}</p>
              ))}
            </div>
          )}

          <UploadZone compact />
        </div>
      </AccordionSection>

      {/* 2. 3D Preview */}
      <AccordionSection
        id="preview"
        title="2. 3D Preview"
        icon={Box}
        iconColor="text-emerald-400"
        isOpen={openSections.preview}
        onToggle={toggleSection}
        summary={`Interactive Three.js viewer · ${stats.nonAirBlocks.toLocaleString()} active blocks · Click any block to inspect coordinates`}
        badge={
          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
            LIVE 3D
          </span>
        }
      >
        <SchematicViewer3D heightClass="h-[460px]" />
      </AccordionSection>

      {/* 3. Block Remover */}
      <AccordionSection
        id="remover"
        title="3. Block Remover"
        icon={Trash2}
        iconColor="text-rose-400"
        accentBorder="border-rose-500/35"
        isOpen={openSections.remover}
        onToggle={toggleSection}
        summary={`${stats.uniqueNonAirTypes} removable block types · ${removedCountTotal.toLocaleString()} blocks removed this session`}
        badge={
          removedCountTotal > 0 ? (
            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
              −{removedCountTotal.toLocaleString()}
            </span>
          ) : undefined
        }
      >
        <BlockRemoverPanel maxHeightClass="max-h-[340px]" />
      </AccordionSection>

      {/* 4. Block Replacer (One-Click Bulk Replacement) */}
      <AccordionSection
        id="replacer"
        title="4. Block Replacer (One-Click Bulk Replace)"
        icon={ArrowLeftRight}
        iconColor="text-cyan-400"
        accentBorder="border-cyan-500/40"
        isOpen={openSections.replacer}
        onToggle={toggleSection}
        summary={`Select source → target → Replace All · ${replacedCountTotal.toLocaleString()} blocks replaced this session`}
        badge={
          replacedCountTotal > 0 ? (
            <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              ↻{replacedCountTotal.toLocaleString()}
            </span>
          ) : (
            <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              QUICK
            </span>
          )
        }
      >
        <QuickBulkReplacerPanel />
      </AccordionSection>

      {/* 5. Multiple Replacement Rules */}
      <AccordionSection
        id="multi-rules"
        title="5. Multiple Replacement Rules"
        icon={Layers}
        iconColor="text-purple-400"
        accentBorder="border-purple-500/35"
        isOpen={openSections['multi-rules']}
        onToggle={toggleSection}
        summary="Queue multiple Find → Replace rules · Conflict & cascade protection · Atomic single-step Undo"
        badge={
          <span className="rounded bg-purple-500/15 px-1.5 py-0.5 font-mono text-[10px] text-purple-300">
            SNAPSHOT
          </span>
        }
      >
        <MultiRuleReplacerPanel />
      </AccordionSection>

      {/* 6. Material Analyzer */}
      <AccordionSection
        id="materials"
        title="6. Material Analyzer"
        icon={ListChecks}
        iconColor="text-amber-400"
        accentBorder="border-amber-500/35"
        isOpen={openSections.materials}
        onToggle={toggleSection}
        summary={`${stats.uniqueNonAirTypes} unique types · ${stats.nonAirBlocks.toLocaleString()} items · ${stats.totalStacks.toLocaleString()} stacks + ${stats.totalRemaining} rem`}
      >
        <MaterialTablePanel showExportBar />
      </AccordionSection>

      {/* 7. Sorting & Filtering */}
      <AccordionSection
        id="filters"
        title="7. Sorting & Filtering"
        icon={Filter}
        iconColor="text-sky-400"
        accentBorder="border-sky-500/35"
        isOpen={openSections.filters}
        onToggle={toggleSection}
        summary={`Sort: ${activeSortLabel}${
          materialFilters.selectedCategories.length > 0
            ? ` · ${materialFilters.selectedCategories.length} categories`
            : ''
        }${materialFilters.groupByCategory ? ' · Grouped' : ''}${
          materialFilters.showAir ? ' · Incl. Air' : ''
        }`}
      >
        <div className="space-y-3">
          <MaterialFilterControlsPanel />
          {!openSections.materials && (
            <button
              type="button"
              onClick={() => openOnlyOrFocus('materials')}
              className="text-xs font-medium text-emerald-400 hover:underline"
            >
              Open Material Analyzer to view filtered results ↑
            </button>
          )}
        </div>
      </AccordionSection>

      {/* 8. Export & Download */}
      <AccordionSection
        id="export"
        title="8. Export & Download"
        icon={Download}
        iconColor="text-emerald-400"
        isOpen={openSections.export}
        onToggle={toggleSection}
        summary={
          history.length > 0
            ? `${history.length} unsaved/session edit(s) ready · Export verified .${metadata.format} or material lists`
            : `Original .${metadata.format} ready · Verified round-trip export & TXT/CSV/JSON reports`
        }
        badge={
          history.length > 0 ? (
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
              {history.length} edits
            </span>
          ) : (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
              VALIDATED
            </span>
          )
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <button
              type="button"
              onClick={exportModified}
              className="flex flex-col items-start rounded-xl border border-emerald-500/40 bg-gradient-to-br from-emerald-600/25 to-cyan-600/15 p-4 text-left transition hover:border-emerald-400 hover:from-emerald-600/35"
            >
              <Download className="mb-2 h-5 w-5 text-emerald-300" />
              <p className="text-sm font-bold text-white">Download Modified Schematic</p>
              <p className="mt-1 text-xs text-slate-300">
                Validated <span className="font-mono">.{metadata.format}</span> preserving
                dimensions, coords &amp; unaffected metadata.
              </p>
            </button>

            <button
              type="button"
              onClick={downloadOriginal}
              className="flex flex-col items-start rounded-xl border border-slate-700 bg-slate-900/70 p-4 text-left transition hover:border-slate-500 hover:bg-slate-800/80"
            >
              <RotateCcw className="mb-2 h-5 w-5 text-slate-300" />
              <p className="text-sm font-bold text-white">Download Original Copy</p>
              <p className="mt-1 text-xs text-slate-400">
                Exact untouched uploaded file ({formatFileSize(schematic.fileSize)}).
              </p>
            </button>

            <button
              type="button"
              disabled={history.length === 0}
              onClick={() => {
                if (settings.confirmDestructive) setConfirmReset(true);
                else resetToOriginal();
              }}
              className="flex flex-col items-start rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-left transition hover:border-rose-500/50 hover:bg-rose-500/15 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <History className="mb-2 h-5 w-5 text-rose-400" />
              <p className="text-sm font-bold text-white">Reset to Original</p>
              <p className="mt-1 text-xs text-slate-400">
                Revert all {history.length} edit(s) back to the original snapshot.
              </p>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <span className="mr-2 text-xs font-semibold text-slate-400">
              Export Material List:
            </span>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  formatTxtReport(
                    stats.materials.filter((m) => !m.isAir),
                    schematic.fileName,
                    settings.stackSize,
                    true
                  ),
                  `${baseName}_materials_categorized.txt`,
                  'text/plain;charset=utf-8',
                  'txt'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <FileText className="h-3.5 w-3.5 text-emerald-400" /> Categorized TXT
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  formatCsvReport(
                    stats.materials.filter((m) => !m.isAir),
                    settings.stackSize
                  ),
                  `${baseName}_materials.csv`,
                  'text/csv;charset=utf-8',
                  'csv'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-cyan-400" /> CSV
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  formatJsonReport(
                    stats.materials.filter((m) => !m.isAir),
                    schematic.fileName,
                    settings.stackSize
                  ),
                  `${baseName}_materials.json`,
                  'application/json;charset=utf-8',
                  'json'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <FileJson className="h-3.5 w-3.5 text-amber-400" /> JSON
            </button>
          </div>

          {/* Collapsible Minecraft Book Export inside Export & Download workspace */}
          <AccordionSection
            id="minecraft-book-export"
            title="Minecraft Book Export"
            icon={BookOpen}
            iconColor="text-amber-400"
            accentBorder="border-amber-500/40"
            isOpen={bookExportOpen}
            onToggle={() => setBookExportOpen((v) => !v)}
            summary={`Page-by-page Book & Quill copy tool · Follows active sort (${activeSortLabel}) · Safe 300-char default limit`}
            badge={
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                BOOK &amp; QUILL
              </span>
            }
          >
            <MinecraftBookExportPanel />
          </AccordionSection>

          {history.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Session Edit Log ({history.length})
              </p>
              <ul className="max-h-32 space-y-1 overflow-y-auto text-xs">
                {[...history].reverse().map((act) => (
                  <li
                    key={act.id}
                    className="flex items-center justify-between rounded-lg bg-slate-900/60 px-2.5 py-1.5"
                  >
                    <span className="truncate text-slate-200">{act.label}</span>
                    <span
                      className={`shrink-0 font-mono text-[11px] ${
                        act.type === 'remove' ? 'text-rose-400' : 'text-cyan-400'
                      }`}
                    >
                      {act.affectedCount.toLocaleString()} blocks
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </AccordionSection>

      <ConfirmModal
        open={confirmReset}
        title="Reset Schematic to Original?"
        description="This reverts every removal and replacement performed in this session. Your original uploaded schematic data remains completely intact."
        confirmLabel="Reset to Original"
        onConfirm={() => {
          resetToOriginal();
          setConfirmReset(false);
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
