import { ShieldCheck, Sliders } from 'lucide-react';
import type { SortMode } from '../core/types';
import { useSchematicStore } from '../store/schematicStore';

export function SettingsView() {
  const settings = useSchematicStore((s) => s.settings);
  const updateSettings = useSchematicStore((s) => s.updateSettings);
  const pushToast = useSchematicStore((s) => s.pushToast);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">Settings &amp; Preferences</h2>
        <p className="text-xs text-slate-400 sm:text-sm">
          All preferences persist locally in your browser via <span className="font-mono">localStorage</span>.
        </p>
      </div>

      <div className="space-y-5 rounded-2xl border border-slate-800/80 bg-[#0d121b] p-6">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <Sliders className="h-4 w-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-white">Analysis &amp; Editor Defaults</h3>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Default Stack Size
            </label>
            <select
              value={settings.stackSize}
              onChange={(e) => {
                updateSettings({ stackSize: Number(e.target.value) });
                pushToast({
                  kind: 'success',
                  title: `Stack size set to ${e.target.value}`,
                  description: 'All material stack counts recalculated.',
                });
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500/60"
            >
              <option value={64}>64 (Standard Blocks &amp; Items)</option>
              <option value={16}>16 (Ender Pearls, Signs, Snowballs)</option>
              <option value={1}>1 (Unstackable Items)</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Default Material Sort Mode
            </label>
            <select
              value={settings.defaultSortMode}
              onChange={(e) =>
                updateSettings({ defaultSortMode: e.target.value as SortMode })
              }
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500/60"
            >
              <option value="qty-desc">Quantity: Largest First</option>
              <option value="qty-asc">Quantity: Smallest First</option>
              <option value="name-asc">Alphabetical: A–Z</option>
              <option value="name-desc">Alphabetical: Z–A</option>
              <option value="id-asc">Minecraft ID</option>
              <option value="category">Category</option>
              <option value="stacks-desc">Stack Count: Highest First</option>
              <option value="pct-desc">Percentage: Highest First</option>
            </select>
          </div>
        </div>

        <div className="space-y-3 pt-2">
          {[
            {
              key: 'confirmDestructive' as const,
              title: 'Confirm before destructive operations',
              desc: 'Ask for confirmation before removing block types or resetting to original.',
            },
            {
              key: 'preserveStatesByDefault' as const,
              title: 'Preserve compatible block states on replace',
              desc: 'Automatically carry over facing, half, shape, axis, and waterlogged states when valid.',
            },
            {
              key: 'showGridByDefault' as const,
              title: 'Show ground grid in 3D viewer',
              desc: 'Display the coordinate grid under the schematic on initial load.',
            },
            {
              key: 'enableVoxelOutlines' as const,
              title: 'Show block outlines by default',
              desc: 'Draw crisp edges around blocks (auto-capped for >20k visible voxels).',
            },
            {
              key: 'showAirByDefault' as const,
              title: 'Show air blocks in Material Analyzer by default',
              desc: 'Include minecraft:air counts when opening the Material Analyzer tab.',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-800/80 bg-slate-900/40 p-3.5 transition hover:border-slate-700"
            >
              <div>
                <p className="text-sm font-medium text-white">{item.title}</p>
                <p className="text-xs text-slate-400">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={settings[item.key]}
                onChange={(e) => updateSettings({ [item.key]: e.target.checked })}
                className="h-4 w-4 shrink-0 accent-emerald-500"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
        <div>
          <p className="font-semibold text-emerald-300">Privacy &amp; Data Integrity Guarantee</p>
          <p className="mt-1 leading-relaxed text-emerald-200/80">
            SchemCraft runs 100% client-side using Web Workers, pako compression, and Three.js.
            Your schematics never leave your device. Every exported schematic is automatically
            re-parsed and dimension-validated before download.
          </p>
        </div>
      </div>
    </div>
  );
}
