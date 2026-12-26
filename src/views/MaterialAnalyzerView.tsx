import { useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  FolderTree,
  LayoutList,
  Search,
  Sparkles,
  Square,
} from 'lucide-react';
import { UploadZone } from '../components/UploadZone';
import {
  formatCopyText,
  formatCsvReport,
  formatJsonReport,
  formatTxtReport,
  sortMaterials,
} from '../core/materialAnalyzer';
import { MATERIAL_CATEGORIES, type MaterialCategory, type SortMode } from '../core/types';
import { useSchematicStore } from '../store/schematicStore';

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: 'qty-desc', label: 'Quantity: Largest First' },
  { value: 'qty-asc', label: 'Quantity: Smallest First' },
  { value: 'name-asc', label: 'Alphabetical: A–Z' },
  { value: 'name-desc', label: 'Alphabetical: Z–A' },
  { value: 'id-asc', label: 'Minecraft ID' },
  { value: 'category', label: 'Category' },
  { value: 'stacks-desc', label: 'Stack Count: Highest First' },
  { value: 'pct-desc', label: 'Percentage: Highest First' },
];

export function MaterialAnalyzerView() {
  const schematic = useSchematicStore((s) => s.schematic);
  const stats = useSchematicStore((s) => s.stats);
  const settings = useSchematicStore((s) => s.settings);
  const highlightedBlockIds = useSchematicStore((s) => s.highlightedBlockIds);
  const toggleHighlightBlock = useSchematicStore((s) => s.toggleHighlightBlock);
  const pushToast = useSchematicStore((s) => s.pushToast);
  const downloadTextFile = useSchematicStore((s) => s.downloadTextFile);

  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>(settings.defaultSortMode);
  const [showAir, setShowAir] = useState(settings.showAirByDefault);
  const [hideZero, setHideZero] = useState(true);
  const [groupByCategory, setGroupByCategory] = useState(false);
  const [compactView, setCompactView] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<MaterialCategory[]>([]);
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([]);
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [showCopyPreview, setShowCopyPreview] = useState(false);

  const stackSize = settings.stackSize;

  const filteredAndSorted = useMemo(() => {
    if (!stats) return [];
    const q = search.trim().toLowerCase();
    const filtered = stats.materials.filter((m) => {
      if (!showAir && m.isAir) return false;
      if (hideZero && m.quantity === 0) return false;
      if (selectedCategories.length > 0 && !selectedCategories.includes(m.category)) {
        return false;
      }
      if (
        q &&
        !m.name.toLowerCase().includes(q) &&
        !m.blockId.toLowerCase().includes(q) &&
        !m.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    return sortMaterials(filtered, sortMode);
  }, [stats, search, showAir, hideZero, selectedCategories, sortMode]);

  const categoryCounts = useMemo(() => {
    const map = new Map<MaterialCategory, number>();
    if (!stats) return map;
    for (const m of stats.materials) {
      if (!showAir && m.isAir) continue;
      map.set(m.category, (map.get(m.category) ?? 0) + 1);
    }
    return map;
  }, [stats, showAir]);

  const grouped = useMemo(() => {
    const groups = new Map<MaterialCategory, typeof filteredAndSorted>();
    for (const item of filteredAndSorted) {
      const arr = groups.get(item.category) ?? [];
      arr.push(item);
      groups.set(item.category, arr);
    }
    return Array.from(groups.entries());
  }, [filteredAndSorted]);

  const exportTargetItems = useMemo(() => {
    if (selectedMaterials.length === 0) return filteredAndSorted;
    const set = new Set(selectedMaterials);
    return filteredAndSorted.filter((m) => set.has(m.blockId));
  }, [filteredAndSorted, selectedMaterials]);

  const totalRequiredItems = useMemo(
    () => exportTargetItems.reduce((sum, m) => sum + m.quantity, 0),
    [exportTargetItems]
  );
  const totalStacksSum = useMemo(
    () =>
      exportTargetItems.reduce((sum, m) => sum + Math.floor(m.quantity / stackSize), 0),
    [exportTargetItems, stackSize]
  );
  const totalRemSum = useMemo(
    () => exportTargetItems.reduce((sum, m) => sum + (m.quantity % stackSize), 0),
    [exportTargetItems, stackSize]
  );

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

  const baseName = schematic.fileName.replace(/\.(schem|nbt|schematic)$/i, '');
  const highlightSet = new Set(highlightedBlockIds);
  const selMatSet = new Set(selectedMaterials);

  const toggleCatFilter = (cat: MaterialCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const toggleMatSel = (id: string) => {
    setSelectedMaterials((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCopy = async () => {
    const text = formatCopyText(exportTargetItems);
    try {
      await navigator.clipboard.writeText(text);
      pushToast({
        kind: 'success',
        title: `Copied ${exportTargetItems.length} materials`,
        description: 'Ready to paste (e.g. STONE x1200).',
      });
    } catch {
      setShowCopyPreview(true);
      pushToast({
        kind: 'info',
        title: 'Clipboard restricted',
        description: 'Use the copy box below to copy manually.',
      });
    }
  };

  const renderRow = (m: (typeof filteredAndSorted)[number]) => {
    const isSel = selMatSet.has(m.blockId);
    const isHi = highlightSet.has(m.blockId);
    const stacks = Math.floor(m.quantity / stackSize);
    const remaining = m.quantity % stackSize;

    return (
      <tr
        key={m.blockId}
        className={`border-b border-slate-800/60 transition hover:bg-slate-800/40 ${
          isSel ? 'bg-emerald-500/5' : ''
        }`}
      >
        <td className={compactView ? 'px-3 py-1.5' : 'px-3 py-2.5'}>
          <button onClick={() => toggleMatSel(m.blockId)} className="text-slate-400 hover:text-white">
            {isSel ? (
              <CheckSquare className="h-4 w-4 text-emerald-400" />
            ) : (
              <Square className="h-4 w-4" />
            )}
          </button>
        </td>
        <td className={compactView ? 'px-3 py-1.5' : 'px-3 py-2.5'}>
          <div className="flex items-center gap-2.5">
            <span
              className="h-4 w-4 shrink-0 rounded border border-white/20"
              style={{ backgroundColor: m.color }}
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">{m.name}</p>
              {!compactView && (
                <p className="truncate font-mono text-[10px] text-slate-400">{m.blockId}</p>
              )}
            </div>
          </div>
        </td>
        {compactView && (
          <td className="px-3 py-1.5 font-mono text-[11px] text-slate-400">{m.blockId}</td>
        )}
        <td className={`${compactView ? 'px-3 py-1.5' : 'px-3 py-2.5'} text-xs text-slate-300`}>
          <span className="rounded-md bg-slate-800/90 px-2 py-0.5 text-[11px]">
            {m.category}
          </span>
        </td>
        <td
          className={`${compactView ? 'px-3 py-1.5' : 'px-3 py-2.5'} text-right font-mono text-xs font-bold text-emerald-300`}
        >
          {m.quantity.toLocaleString()}
        </td>
        <td
          className={`${compactView ? 'px-3 py-1.5' : 'px-3 py-2.5'} text-right font-mono text-xs text-slate-200`}
        >
          {stacks.toLocaleString()}
        </td>
        <td
          className={`${compactView ? 'px-3 py-1.5' : 'px-3 py-2.5'} text-right font-mono text-xs text-cyan-300`}
        >
          {remaining}
        </td>
        <td className={`${compactView ? 'px-3 py-1.5' : 'px-3 py-2.5'} text-right`}>
          <div className="flex items-center justify-end gap-2">
            {!compactView && (
              <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-slate-800 sm:block">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400"
                  style={{ width: `${Math.min(100, Math.max(2, m.percentage))}%` }}
                />
              </div>
            )}
            <span className="w-12 font-mono text-xs text-slate-300">
              {m.isAir ? '—' : `${m.percentage.toFixed(1)}%`}
            </span>
          </div>
        </td>
        <td className={`${compactView ? 'px-3 py-1.5' : 'px-3 py-2.5'} text-right`}>
          <button
            onClick={() => toggleHighlightBlock(m.blockId)}
            title="Highlight in 3D view"
            className={`rounded-md p-1 transition ${
              isHi
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-slate-500 hover:bg-slate-800 hover:text-cyan-300'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
          </button>
        </td>
      </tr>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Material List Analyzer</h2>
          <p className="text-xs text-slate-400 sm:text-sm">
            Exact counts computed directly from voxel data · Stack formula:{' '}
            <span className="font-mono text-emerald-300">floor(qty / {stackSize})</span> stacks,{' '}
            <span className="font-mono text-cyan-300">qty % {stackSize}</span> remaining.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0d121b] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy List
          </button>
          <button
            onClick={() =>
              downloadTextFile(
                formatTxtReport(exportTargetItems, schematic.fileName, stackSize, groupByCategory),
                `${baseName}_materials${groupByCategory ? '_categorized' : ''}.txt`,
                'text/plain;charset=utf-8',
                'txt'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0d121b] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <FileText className="h-3.5 w-3.5 text-emerald-400" />
            TXT
          </button>
          <button
            onClick={() =>
              downloadTextFile(
                formatCsvReport(exportTargetItems, stackSize),
                `${baseName}_materials.csv`,
                'text/csv;charset=utf-8',
                'csv'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0d121b] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-cyan-400" />
            CSV
          </button>
          <button
            onClick={() =>
              downloadTextFile(
                formatJsonReport(exportTargetItems, schematic.fileName, stackSize),
                `${baseName}_materials.json`,
                'application/json;charset=utf-8',
                'json'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0d121b] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <FileJson className="h-3.5 w-3.5 text-amber-400" />
            JSON
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0d121b] p-3.5">
          <p className="text-[11px] text-slate-400">
            {selectedMaterials.length > 0 ? 'Selected Types' : 'Unique Block Types'}
          </p>
          <p className="mt-0.5 font-mono text-xl font-bold text-white">
            {exportTargetItems.length.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0d121b] p-3.5">
          <p className="text-[11px] text-slate-400">Total Required Items</p>
          <p className="mt-0.5 font-mono text-xl font-bold text-emerald-300">
            {totalRequiredItems.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0d121b] p-3.5">
          <p className="text-[11px] text-slate-400">Total Full Stacks (×{stackSize})</p>
          <p className="mt-0.5 font-mono text-xl font-bold text-cyan-300">
            {totalStacksSum.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0d121b] p-3.5">
          <p className="text-[11px] text-slate-400">Total Remaining Loose Items</p>
          <p className="mt-0.5 font-mono text-xl font-bold text-amber-300">
            {totalRemSum.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Copy-Ready Output Drawer */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#0d121b]">
        <button
          onClick={() => setShowCopyPreview((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-medium text-slate-300 hover:text-white"
        >
          <span>
            {showCopyPreview ? 'Hide' : 'Show'} copy-ready output preview (
            {exportTargetItems.length} entries)
          </span>
          <span className="font-mono text-emerald-400">
            {showCopyPreview ? '−' : '+'}
          </span>
        </button>
        {showCopyPreview && (
          <div className="border-t border-slate-800/80 p-3">
            <pre className="max-h-40 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-xs text-emerald-300">
              {formatCopyText(exportTargetItems) || '(No items match filter)'}
            </pre>
          </div>
        )}
      </div>

      {/* Controls Toolbar */}
      <div className="space-y-3 rounded-2xl border border-slate-800/80 bg-[#0d121b] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search block name, ID, or category..."
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 py-2 pr-3 pl-9 text-sm text-white placeholder-slate-500 outline-none focus:border-emerald-500/60"
            />
          </div>

          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-200 outline-none focus:border-emerald-500/60"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <button
            onClick={() => setGroupByCategory((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              groupByCategory
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <FolderTree className="h-3.5 w-3.5" />
            Categories
          </button>

          <button
            onClick={() => setCompactView((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              compactView
                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <LayoutList className="h-3.5 w-3.5" />
            {compactView ? 'Compact' : 'Detailed'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {MATERIAL_CATEGORIES.filter((c) => (categoryCounts.get(c) ?? 0) > 0).map((cat) => {
              const active = selectedCategories.includes(cat);
              return (
                <button
                  key={cat}
                  onClick={() => toggleCatFilter(cat)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {cat}{' '}
                  <span className="font-mono text-slate-500">
                    ({categoryCounts.get(cat)})
                  </span>
                </button>
              );
            })}
            {selectedCategories.length > 0 && (
              <button
                onClick={() => setSelectedCategories([])}
                className="px-2 py-1 text-[11px] font-medium text-rose-400 hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-300">
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showAir}
                onChange={(e) => setShowAir(e.target.checked)}
                className="accent-emerald-500"
              />
              Show Air
            </label>
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={hideZero}
                onChange={(e) => setHideZero(e.target.checked)}
                className="accent-emerald-500"
              />
              Hide Zero
            </label>
          </div>
        </div>

        {selectedMaterials.length > 0 && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            <span>
              <b>{selectedMaterials.length}</b> material
              {selectedMaterials.length > 1 ? 's' : ''} selected for targeted export/copy.
            </span>
            <div className="flex items-center gap-3">
              <button
                onClick={() =>
                  downloadTextFile(
                    formatTxtReport(exportTargetItems, schematic.fileName, stackSize, true),
                    `${baseName}_selected_materials.txt`,
                    'text/plain;charset=utf-8',
                    'txt'
                  )
                }
                className="inline-flex items-center gap-1 font-semibold hover:underline"
              >
                <Download className="h-3 w-3" /> Export Selected
              </button>
              <button
                onClick={() => setSelectedMaterials([])}
                className="text-slate-300 hover:text-white"
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Table Output: Flat or Categorized */}
      {groupByCategory ? (
        <div className="space-y-3">
          {grouped.map(([cat, list]) => {
            const collapsed = Boolean(collapsedCats[cat]);
            const catQty = list.reduce((s, i) => s + i.quantity, 0);
            return (
              <div
                key={cat}
                className="overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0d121b]"
              >
                <button
                  onClick={() =>
                    setCollapsedCats((prev) => ({ ...prev, [cat]: !collapsed }))
                  }
                  className="flex w-full items-center justify-between bg-slate-900/70 px-4 py-3 text-left transition hover:bg-slate-900"
                >
                  <div className="flex items-center gap-2">
                    {collapsed ? (
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-emerald-400" />
                    )}
                    <span className="text-sm font-semibold text-white">{cat}</span>
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                      {list.length} types
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold text-emerald-300">
                    {catQty.toLocaleString()} items
                  </span>
                </button>
                {!collapsed && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="border-b border-slate-800 bg-slate-950/40 text-[11px] uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="w-10 px-3 py-2" />
                          <th className="px-3 py-2">Block</th>
                          {compactView && <th className="px-3 py-2">Minecraft ID</th>}
                          <th className="px-3 py-2">Category</th>
                          <th className="px-3 py-2 text-right">Quantity</th>
                          <th className="px-3 py-2 text-right">Stacks</th>
                          <th className="px-3 py-2 text-right">Rem</th>
                          <th className="px-3 py-2 text-right">% Total</th>
                          <th className="w-10 px-3 py-2 text-right">3D</th>
                        </tr>
                      </thead>
                      <tbody>{list.map(renderRow)}</tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0d121b]">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="w-10 px-3 py-2.5">
                    <button
                      onClick={() => {
                        if (selectedMaterials.length === filteredAndSorted.length) {
                          setSelectedMaterials([]);
                        } else {
                          setSelectedMaterials(filteredAndSorted.map((m) => m.blockId));
                        }
                      }}
                      className="text-slate-400 hover:text-white"
                      title="Select all visible"
                    >
                      {selectedMaterials.length > 0 &&
                      selectedMaterials.length === filteredAndSorted.length ? (
                        <CheckSquare className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>
                  </th>
                  <th className="px-3 py-2.5">Block</th>
                  {compactView && <th className="px-3 py-2.5">Minecraft ID</th>}
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5 text-right">Quantity</th>
                  <th className="px-3 py-2.5 text-right">Stacks (÷{stackSize})</th>
                  <th className="px-3 py-2.5 text-right">Remaining</th>
                  <th className="px-3 py-2.5 text-right">% Share</th>
                  <th className="w-10 px-3 py-2.5 text-right">3D</th>
                </tr>
              </thead>
              <tbody>
                {filteredAndSorted.length === 0 ? (
                  <tr>
                    <td colSpan={compactView ? 9 : 8} className="py-12 text-center text-sm text-slate-500">
                      No materials match your current filters.
                    </td>
                  </tr>
                ) : (
                  filteredAndSorted.map(renderRow)
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
