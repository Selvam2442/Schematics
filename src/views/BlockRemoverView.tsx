import { BlockRemoverPanel } from '../components/BlockRemoverPanel';
import { SchematicViewer3D } from '../components/SchematicViewer3D';
import { UploadZone } from '../components/UploadZone';
import { useSchematicStore } from '../store/schematicStore';

export function BlockRemoverView() {
  const schematic = useSchematicStore((s) => s.schematic);
  const stats = useSchematicStore((s) => s.stats);

  if (!schematic || !stats) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <h2 className="text-xl font-bold text-white">Universal Block Remover</h2>
        <p className="text-sm text-slate-400">
          Upload a schematic to detect every block type inside and remove any selection cleanly.
        </p>
        <UploadZone />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-white">Universal Block Remover</h2>
        <p className="text-xs text-slate-400 sm:text-sm">
          Select any combination of the{' '}
          <b className="text-emerald-300">{stats.uniqueNonAirTypes}</b> detected block types to
          convert to <span className="font-mono">minecraft:air</span> while preserving exact
          dimensions &amp; coordinates.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-12">
        <div className="rounded-2xl border border-slate-800/80 bg-[#0d121b] p-4 xl:col-span-6">
          <BlockRemoverPanel maxHeightClass="max-h-[450px]" />
        </div>
        <div className="xl:col-span-6">
          <SchematicViewer3D heightClass="h-[580px]" />
        </div>
      </div>
    </div>
  );
}
