import { useState } from 'react';
import { ArrowLeftRight, Layers } from 'lucide-react';
import { MultiRuleReplacerPanel } from '../components/MultiRuleReplacerPanel';
import { QuickBulkReplacerPanel } from '../components/QuickBulkReplacerPanel';
import { SchematicViewer3D } from '../components/SchematicViewer3D';
import { UploadZone } from '../components/UploadZone';
import { useSchematicStore } from '../store/schematicStore';

export function BlockReplacerView() {
  const schematic = useSchematicStore((s) => s.schematic);
  const stats = useSchematicStore((s) => s.stats);
  const [mode, setMode] = useState<'quick' | 'rules'>('quick');

  if (!schematic || !stats) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <h2 className="text-xl font-bold text-white">Universal Bulk Block Replacer</h2>
        <p className="text-sm text-slate-400">
          Upload a schematic to replace any block type in one click or run atomic multi-rule
          replacement queues.
        </p>
        <UploadZone />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Universal Bulk Block Replacer</h2>
          <p className="text-xs text-slate-400 sm:text-sm">
            Replace all occurrences of any block instantly or queue multiple non-cascading rules.
          </p>
        </div>

        <div className="flex rounded-xl border border-slate-800 bg-[#0d121b] p-1">
          <button
            type="button"
            onClick={() => setMode('quick')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mode === 'quick'
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" /> Quick Replace All
          </button>
          <button
            type="button"
            onClick={() => setMode('rules')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mode === 'rules'
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" /> Multiple Rules
          </button>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-12">
        <div className="rounded-2xl border border-slate-800/80 bg-[#0d121b] p-5 xl:col-span-6">
          {mode === 'quick' ? <QuickBulkReplacerPanel /> : <MultiRuleReplacerPanel />}
        </div>
        <div className="xl:col-span-6">
          <SchematicViewer3D heightClass="h-[560px]" />
        </div>
      </div>
    </div>
  );
}
