import { useState } from 'react';
import {
  ArrowLeftRight,
  Box,
  Download,
  History,
  LayoutDashboard,
  ListChecks,
  Loader2,
  Menu,
  Redo2,
  Settings,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { ToastContainer } from './components/ToastContainer';
import type { NavSection } from './core/types';
import { useSchematicStore } from './store/schematicStore';
import { BlockRemoverView } from './views/BlockRemoverView';
import { BlockReplacerView } from './views/BlockReplacerView';
import { DashboardView } from './views/DashboardView';
import { ExportHistoryView } from './views/ExportHistoryView';
import { MaterialAnalyzerView } from './views/MaterialAnalyzerView';
import { SchematicEditorView } from './views/SchematicEditorView';
import { SettingsView } from './views/SettingsView';

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'editor', label: 'Schematic Editor', icon: Box },
  { id: 'analyzer', label: 'Material Analyzer', icon: ListChecks },
  { id: 'remover', label: 'Block Remover', icon: Trash2 },
  { id: 'replacer', label: 'Block Replacer', icon: ArrowLeftRight },
  { id: 'history', label: 'Export History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeSection = useSchematicStore((s) => s.activeSection);
  const setActiveSection = useSchematicStore((s) => s.setActiveSection);
  const schematic = useSchematicStore((s) => s.schematic);
  const stats = useSchematicStore((s) => s.stats);
  const history = useSchematicStore((s) => s.history);
  const redoStack = useSchematicStore((s) => s.redoStack);
  const undo = useSchematicStore((s) => s.undo);
  const redo = useSchematicStore((s) => s.redo);
  const exportModified = useSchematicStore((s) => s.exportModified);
  const isProcessing = useSchematicStore((s) => s.isProcessing);
  const processStage = useSchematicStore((s) => s.processStage);
  const processPercent = useSchematicStore((s) => s.processPercent);
  const cancelProcessing = useSchematicStore((s) => s.cancelProcessing);
  const closeSchematic = useSchematicStore((s) => s.closeSchematic);

  const handleNav = (id: NavSection) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
  };

  const renderView = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardView />;
      case 'editor':
        return <SchematicEditorView />;
      case 'analyzer':
        return <MaterialAnalyzerView />;
      case 'remover':
        return <BlockRemoverView />;
      case 'replacer':
        return <BlockReplacerView />;
      case 'history':
        return <ExportHistoryView />;
      case 'settings':
        return <SettingsView />;
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0a0d14]">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
        <button
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 shadow-lg shadow-emerald-950/60">
            <Box className="h-5 w-5 text-slate-950" strokeWidth={2.5} />
          </div>
          <div>
            <p className="text-sm font-extrabold tracking-tight text-white">SchemCraft</p>
            <p className="font-mono text-[10px] text-emerald-400">by Selvam</p>
          </div>
        </button>

        <button
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {NAV_ITEMS.map((item) => {
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              className={`group flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                active
                  ? 'bg-gradient-to-r from-emerald-500/20 to-cyan-500/10 text-emerald-300 ring-1 ring-emerald-500/30'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
              }`}
            >
              <item.icon
                className={`h-4 w-4 shrink-0 ${
                  active ? 'text-emerald-400' : 'text-slate-500 group-hover:text-slate-300'
                }`}
              />
              <span>{item.label}</span>
              {item.id === 'analyzer' && stats && (
                <span className="ml-auto rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                  {stats.uniqueNonAirTypes}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Schematic Card in Sidebar */}
      <div className="border-t border-slate-800/80 p-3">
        {schematic ? (
          <div className="rounded-xl border border-slate-800 bg-[#0f141f] p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[11px] font-semibold text-white">
                  {schematic.fileName}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-emerald-400">
                  {schematic.metadata.width}×{schematic.metadata.height}×
                  {schematic.metadata.length} · .{schematic.metadata.format}
                </p>
              </div>
              <button
                onClick={closeSchematic}
                title="Close schematic"
                className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-800 px-3 py-2.5 text-center text-[11px] text-slate-500">
            No schematic loaded
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#080a0f] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-800/80 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-slate-800">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-800/80 bg-[#080a0f]/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {NAV_ITEMS.find((n) => n.id === activeSection)?.label}
              </p>
              {schematic && stats && (
                <p className="hidden truncate font-mono text-[11px] text-slate-400 sm:block">
                  {schematic.fileName} · {stats.nonAirBlocks.toLocaleString()} blocks ·{' '}
                  {schematic.metadata.formatLabel}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {schematic && (
              <>
                <button
                  onClick={undo}
                  disabled={history.length === 0}
                  title="Undo last edit"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0d121b] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-35"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Undo</span>
                </button>
                <button
                  onClick={redo}
                  disabled={redoStack.length === 0}
                  title="Redo"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0d121b] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-35"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Redo</span>
                </button>
                <button
                  onClick={exportModified}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg shadow-emerald-950/40 transition hover:from-emerald-500 hover:to-cyan-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Export Schematic</span>
                  <span className="sm:hidden">Export</span>
                </button>
              </>
            )}
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 p-4 sm:p-6">{renderView()}</main>

        {/* Minimal Footer */}
        <footer className="border-t border-slate-800/60 px-6 py-3 text-center text-[11px] text-slate-500">
          SchemCraft — Local in-browser Minecraft Schematic Editor &amp; Material Analyzer ·
          Supports <span className="font-mono">.schem</span>,{' '}
          <span className="font-mono">.nbt</span> &amp;{' '}
          <span className="font-mono">.schematic</span>
        </footer>
      </div>

      {/* Off-thread Worker Progress Overlay */}
      {isProcessing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-emerald-500/30 bg-[#0d121b] p-6 text-center shadow-2xl">
            <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-emerald-400" />
            <p className="text-sm font-semibold text-white">{processStage || 'Processing...'}</p>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
                style={{ width: `${Math.max(10, processPercent)}%` }}
              />
            </div>
            <button
              onClick={cancelProcessing}
              className="mt-4 rounded-xl border border-slate-700 px-4 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <ToastContainer />
    </div>
  );
}
