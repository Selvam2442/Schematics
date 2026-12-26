import {
  ArrowLeftRight,
  Box,
  Boxes,
  Download,
  Eraser,
  FileCode2,
  History,
  Layers,
  ListChecks,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { SchematicViewer3D } from '../components/SchematicViewer3D';
import { formatFileSize, UploadZone } from '../components/UploadZone';
import { useSchematicStore } from '../store/schematicStore';

export function DashboardView() {
  const schematic = useSchematicStore((s) => s.schematic);
  const stats = useSchematicStore((s) => s.stats);
  const history = useSchematicStore((s) => s.history);
  const removedCountTotal = useSchematicStore((s) => s.removedCountTotal);
  const replacedCountTotal = useSchematicStore((s) => s.replacedCountTotal);
  const setActiveSection = useSchematicStore((s) => s.setActiveSection);
  const toggleHighlightBlock = useSchematicStore((s) => s.toggleHighlightBlock);
  const exportModified = useSchematicStore((s) => s.exportModified);
  const downloadOriginal = useSchematicStore((s) => s.downloadOriginal);
  const settings = useSchematicStore((s) => s.settings);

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
              Inspect <span className="font-mono text-emerald-300">.schem</span>,{' '}
              <span className="font-mono text-cyan-300">.nbt</span>, and{' '}
              <span className="font-mono text-amber-300">.schematic</span> builds in interactive
              3D, remove or replace any block type with full undo/redo, analyze exact survival
              material stacks, and export validated lossless schematics.
            </p>
          </div>
        </div>

        <UploadZone />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Box,
              color: 'text-emerald-400',
              title: 'Interactive 3D Viewer',
              desc: 'Instanced rendering, occlusion culling, layer slices & raycast block inspector.',
            },
            {
              icon: Trash2,
              color: 'text-rose-400',
              title: 'Universal Block Remover',
              desc: 'Detect every block ID in the file and remove single or multiple types to air.',
            },
            {
              icon: ArrowLeftRight,
              color: 'text-cyan-400',
              title: 'Block Replacer',
              desc: 'Swap any block with state transfer rules, warnings, and instant before/after view.',
            },
            {
              icon: ListChecks,
              color: 'text-amber-400',
              title: 'Exact Material Lists',
              desc: 'Automatic categories, 8 sort modes, accurate stack math & TXT/CSV/JSON export.',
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
  const topMaterials = stats.materials.filter((m) => !m.isAir).slice(0, 8);

  const statCards = [
    {
      label: 'Total Blocks (Volume)',
      value: stats.totalBlocks.toLocaleString(),
      sub: `${metadata.width} × ${metadata.height} × ${metadata.length}`,
      icon: Box,
      accent: 'text-cyan-400',
    },
    {
      label: 'Non-Air Blocks',
      value: stats.nonAirBlocks.toLocaleString(),
      sub: `${stats.airBlocks.toLocaleString()} air blocks`,
      icon: Boxes,
      accent: 'text-emerald-400',
    },
    {
      label: 'Unique Block Types',
      value: stats.uniqueNonAirTypes.toLocaleString(),
      sub: `${stats.uniqueBlockTypes} incl. air`,
      icon: Layers,
      accent: 'text-sky-400',
    },
    {
      label: 'Total Required Stacks',
      value: stats.totalStacks.toLocaleString(),
      sub: `+${stats.totalRemaining.toLocaleString()} rem (÷${settings.stackSize})`,
      icon: ListChecks,
      accent: 'text-amber-400',
    },
    {
      label: 'Removed Blocks',
      value: removedCountTotal.toLocaleString(),
      sub: 'Converted to air',
      icon: Eraser,
      accent: 'text-rose-400',
    },
    {
      label: 'Replaced Blocks',
      value: replacedCountTotal.toLocaleString(),
      sub: `${history.length} edit action${history.length === 1 ? '' : 's'}`,
      icon: ArrowLeftRight,
      accent: 'text-purple-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & File Metadata Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800/80 bg-[#0d121b] p-5">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <FileCode2 className="h-5 w-5 text-emerald-400" />
            <h2 className="truncate text-lg font-bold text-white">{schematic.fileName}</h2>
            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
              {metadata.formatLabel}
            </span>
            <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
              {formatFileSize(schematic.fileSize)}
            </span>
            <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-400">
              {metadata.compression}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
            <span>
              Dimensions:{' '}
              <b className="font-mono text-slate-200">
                {metadata.width}W × {metadata.height}H × {metadata.length}L
              </b>
            </span>
            {metadata.dataVersion !== undefined && (
              <span>
                DataVersion: <b className="font-mono text-slate-200">{metadata.dataVersion}</b>
              </span>
            )}
            <span>
              Entities: <b className="font-mono text-slate-200">{metadata.entityCount}</b>
            </span>
            <span>
              Block Entities:{' '}
              <b className="font-mono text-slate-200">{metadata.blockEntityCount}</b>
            </span>
            {metadata.author && (
              <span>
                Author: <b className="text-slate-200">{metadata.author}</b>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={downloadOriginal}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Original Copy
          </button>
          <button
            onClick={exportModified}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-emerald-950/40 transition hover:from-emerald-500 hover:to-cyan-500"
          >
            <Download className="h-3.5 w-3.5" />
            Export Modified
          </button>
        </div>
      </div>

      {/* Format Notes */}
      {metadata.notes.length > 0 && (
        <div className="space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          {metadata.notes.map((n, i) => (
            <p key={i}>• {n}</p>
          ))}
        </div>
      )}

      {/* Statistics KPI Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {statCards.map((c) => (
          <div
            key={c.label}
            className="rounded-xl border border-slate-800/80 bg-[#0d121b] p-4 transition hover:border-slate-700"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-400">{c.label}</span>
              <c.icon className={`h-4 w-4 ${c.accent}`} />
            </div>
            <p className="font-mono text-2xl font-bold tracking-tight text-white">{c.value}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">{c.sub}</p>
          </div>
        ))}
      </div>

      {/* Main Split: 3D Preview + Top Materials */}
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <SchematicViewer3D compact heightClass="h-[460px]" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => setActiveSection('editor')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0d121b] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
            >
              <Box className="h-3.5 w-3.5" />
              Open Full 3D Editor
            </button>
            <button
              onClick={() => setActiveSection('remover')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0d121b] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-rose-500/50 hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Blocks
            </button>
            <button
              onClick={() => setActiveSection('replacer')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0d121b] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-500/50 hover:text-cyan-300"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Replace Blocks
            </button>
            <button
              onClick={() => setActiveSection('analyzer')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0d121b] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
            >
              <ListChecks className="h-3.5 w-3.5" />
              Full Material List
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-slate-800/80 bg-[#0d121b] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Top Materials</h3>
              <button
                onClick={() => setActiveSection('analyzer')}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                View All →
              </button>
            </div>
            <div className="space-y-2.5">
              {topMaterials.map((m) => (
                <button
                  key={m.blockId}
                  onClick={() => toggleHighlightBlock(m.blockId)}
                  className="group w-full rounded-lg border border-transparent bg-slate-900/50 p-2 text-left transition hover:border-cyan-500/40 hover:bg-slate-900"
                  title="Click to highlight in 3D preview"
                >
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded border border-white/20"
                        style={{ backgroundColor: m.color }}
                      />
                      <span className="truncate font-medium text-slate-200 group-hover:text-cyan-300">
                        {m.name}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-slate-300">
                      {m.quantity.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400"
                        style={{ width: `${Math.min(100, Math.max(2, m.percentage))}%` }}
                      />
                    </div>
                    <span className="w-11 text-right font-mono text-[10px] text-slate-500">
                      {m.percentage.toFixed(1)}%
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800/80 bg-[#0d121b] p-4">
            <div className="mb-2.5 flex items-center gap-2">
              <History className="h-4 w-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-white">Session Edits</h3>
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">
                No edits yet. Your original schematic is safely preserved.
              </p>
            ) : (
              <ul className="max-h-36 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {[...history].reverse().map((act) => (
                  <li
                    key={act.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/60 px-2.5 py-1.5"
                  >
                    <span className="truncate text-slate-200">{act.label}</span>
                    <span
                      className={`shrink-0 font-mono text-[11px] ${
                        act.type === 'remove' ? 'text-rose-400' : 'text-cyan-400'
                      }`}
                    >
                      {act.affectedCount.toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Replace File Dropzone */}
      <UploadZone compact />
    </div>
  );
}
