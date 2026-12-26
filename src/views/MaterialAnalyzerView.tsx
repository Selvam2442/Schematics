import {
  MaterialFilterControlsPanel,
  MaterialTablePanel,
} from '../components/MaterialPanels';
import { UploadZone } from '../components/UploadZone';
import { useSchematicStore } from '../store/schematicStore';

export function MaterialAnalyzerView() {
  const schematic = useSchematicStore((s) => s.schematic);
  const stats = useSchematicStore((s) => s.stats);
  const settings = useSchematicStore((s) => s.settings);

  if (!schematic || !stats) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <h2 className="text-xl font-bold text-white">Advanced Material Analyzer</h2>
        <p className="text-sm text-slate-400">
          Upload a schematic to compute exact block counts, survival stacks, categories, and exports.
        </p>
        <UploadZone />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-white">Material List Analyzer</h2>
        <p className="text-xs text-slate-400 sm:text-sm">
          Exact counts computed directly from voxel data · Stack formula:{' '}
          <span className="font-mono text-emerald-300">
            floor(qty / {settings.stackSize})
          </span>{' '}
          stacks, <span className="font-mono text-cyan-300">qty % {settings.stackSize}</span>{' '}
          remaining.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-800/80 bg-[#0d121b] p-4">
        <MaterialFilterControlsPanel />
      </div>

      <div className="rounded-2xl border border-slate-800/80 bg-[#0d121b] p-4">
        <MaterialTablePanel showExportBar />
      </div>
    </div>
  );
}
