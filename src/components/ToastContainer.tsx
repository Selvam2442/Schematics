import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useSchematicStore } from '../store/schematicStore';

export function ToastContainer() {
  const toasts = useSchematicStore((s) => s.toasts);
  const dismissToast = useSchematicStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
      {toasts.map((t) => {
        const icon =
          t.kind === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : t.kind === 'error' ? (
            <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
          ) : t.kind === 'warning' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-cyan-400" />
          );

        const border =
          t.kind === 'success'
            ? 'border-emerald-500/35'
            : t.kind === 'error'
              ? 'border-rose-500/35'
              : t.kind === 'warning'
                ? 'border-amber-500/35'
                : 'border-cyan-500/35';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border ${border} bg-[#0f141e]/95 p-3.5 shadow-2xl backdrop-blur-md animate-slideUp`}
          >
            <div className="mt-0.5">{icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-xs text-slate-300">{t.description}</p>
              )}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="rounded p-0.5 text-slate-500 transition hover:bg-slate-800 hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
