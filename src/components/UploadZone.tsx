import { useRef, useState } from 'react';
import { Box, FileCode2, FolderOpen, ShieldCheck, Upload } from 'lucide-react';
import { SAMPLE_SCHEMATICS } from '../core/sampleSchematics';
import { useSchematicStore } from '../store/schematicStore';

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadZone({ compact = false }: { compact?: boolean }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const loadFile = useSchematicStore((s) => s.loadFile);
  const loadBytes = useSchematicStore((s) => s.loadBytes);
  const isProcessing = useSchematicStore((s) => s.isProcessing);
  const error = useSchematicStore((s) => s.error);
  const clearError = useSchematicStore((s) => s.clearError);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    loadFile(files[0]);
  };

  const handleSample = async (sampleId: string) => {
    const sample = SAMPLE_SCHEMATICS.find((s) => s.id === sampleId);
    if (!sample) return;
    const { fileName, bytes } = sample.build();
    await loadBytes(bytes, fileName);
  };

  return (
    <div className="space-y-5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 border-dashed transition-all duration-200 ${
          dragging
            ? 'border-emerald-400 bg-emerald-500/10 shadow-[0_0_40px_-10px_rgba(16,185,129,0.45)]'
            : 'border-slate-700/90 bg-[#0d121b] hover:border-emerald-500/60 hover:bg-[#101723]'
        } ${compact ? 'p-5' : 'px-6 py-12 text-center'}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".schem,.nbt,.schematic"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div
          className={`flex ${
            compact ? 'flex-row items-center justify-between gap-4' : 'flex-col items-center'
          }`}
        >
          <div className={`flex ${compact ? 'items-center gap-3.5' : 'flex-col items-center'}`}>
            <div className="mb-0 flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/20 to-cyan-500/10 text-emerald-400 transition group-hover:scale-105">
              <Upload className="h-6 w-6" />
            </div>
            <div className={compact ? 'text-left' : 'mt-4 text-center'}>
              <h3 className={`${compact ? 'text-sm' : 'text-lg'} font-semibold text-white`}>
                Drop your Minecraft schematic here
              </h3>
              <p className="mt-1 text-xs text-slate-400 sm:text-sm">
                Supports Sponge <span className="font-mono text-emerald-300">.schem</span> (v1/v2/v3),
                Structure <span className="font-mono text-cyan-300">.nbt</span>, and Legacy{' '}
                <span className="font-mono text-amber-300">.schematic</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isProcessing}
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            className={`${
              compact ? '' : 'mt-6'
            } inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-950/50 transition hover:from-emerald-500 hover:to-cyan-500 disabled:opacity-50`}
          >
            <FolderOpen className="h-4 w-4" />
            Browse Files
          </button>
        </div>

        {!compact && (
          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              100% local in-browser processing
            </span>
            <span className="flex items-center gap-1.5">
              <Box className="h-3.5 w-3.5 text-cyan-400" />
              Zero uploads to external servers
            </span>
            <span className="flex items-center gap-1.5">
              <FileCode2 className="h-3.5 w-3.5 text-amber-400" />
              Lossless NBT &amp; metadata preservation
            </span>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200">
          <div>
            <p className="font-semibold text-rose-300">Error loading schematic</p>
            <p className="mt-0.5">{error}</p>
          </div>
          <button
            onClick={clearError}
            className="rounded px-2 py-0.5 text-rose-300 hover:bg-rose-500/20"
          >
            Dismiss
          </button>
        </div>
      )}

      {!compact && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Try Real Sample Schematics (Encoded &amp; Parsed Live)
            </h4>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {SAMPLE_SCHEMATICS.map((sample) => (
              <button
                key={sample.id}
                disabled={isProcessing}
                onClick={() => handleSample(sample.id)}
                className="group rounded-xl border border-slate-800/90 bg-[#0d121b] p-4 text-left transition hover:border-emerald-500/50 hover:bg-[#111926] disabled:opacity-50"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-medium text-emerald-300">
                    {sample.format}
                  </span>
                  <span className="text-[11px] text-slate-500 transition group-hover:text-emerald-400">
                    Load →
                  </span>
                </div>
                <p className="text-sm font-semibold text-white">{sample.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {sample.description}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
