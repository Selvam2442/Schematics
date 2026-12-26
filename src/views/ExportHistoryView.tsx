import { CheckCircle2, Clock, FileCode2, FileText, Trash2 } from 'lucide-react';
import { formatFileSize } from '../components/UploadZone';
import { useSchematicStore } from '../store/schematicStore';

export function ExportHistoryView() {
  const exportHistory = useSchematicStore((s) => s.exportHistory);
  const clearExportHistory = useSchematicStore((s) => s.clearExportHistory);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Export History</h2>
          <p className="text-xs text-slate-400 sm:text-sm">
            Local browser log of every verified schematic export and material list download.
          </p>
        </div>

        {exportHistory.length > 0 && (
          <button
            onClick={clearExportHistory}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear History
          </button>
        )}
      </div>

      {exportHistory.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800/80 bg-[#0d121b] py-16 text-center">
          <Clock className="mb-3 h-10 w-10 text-slate-700" />
          <p className="text-sm font-semibold text-slate-300">No exports recorded yet</p>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Whenever you download a modified schematic, original copy, or TXT/CSV/JSON material
            report, its validation metadata will appear here.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0d121b]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Exported File</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Dimensions</th>
                  <th className="px-4 py-3 text-right">Blocks</th>
                  <th className="px-4 py-3 text-right">Size</th>
                  <th className="px-4 py-3">Validation</th>
                  <th className="px-4 py-3 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {exportHistory.map((item) => {
                  const isSchem =
                    item.exportType === 'modified-schematic' ||
                    item.exportType === 'original-copy';
                  return (
                    <tr
                      key={item.id}
                      className="border-b border-slate-800/60 transition hover:bg-slate-800/30"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {isSchem ? (
                            <FileCode2 className="h-4 w-4 shrink-0 text-emerald-400" />
                          ) : (
                            <FileText className="h-4 w-4 shrink-0 text-cyan-400" />
                          )}
                          <div>
                            <p className="font-mono font-medium text-white">{item.fileName}</p>
                            {item.note && (
                              <p className="text-[10px] text-amber-400">{item.note}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                          {item.exportType}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300">
                        {item.dimensions ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-300">
                        {item.nonAirBlocks !== undefined
                          ? item.nonAirBlocks.toLocaleString()
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-400">
                        {formatFileSize(item.fileSize)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Verified
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-400">
                        {new Date(item.timestamp).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
