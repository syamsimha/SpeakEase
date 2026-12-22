import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import { useApp } from '../context/useApp';

export function Toast() {
  const { toast, dismissToast } = useApp();

  if (!toast) return null;

  const styles =
    toast.variant === 'error'
      ? 'border-red-300 bg-red-50 text-red-950'
      : toast.variant === 'info'
        ? 'border-blue-300 bg-blue-50 text-slate-950'
        : 'border-emerald-300 bg-emerald-50 text-emerald-950';

  const Icon =
    toast.variant === 'error'
      ? AlertCircle
      : toast.variant === 'info'
        ? Info
        : CheckCircle2;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-24 right-4 z-50 flex max-w-sm items-center gap-3 rounded-2xl border-2 px-4 py-3 shadow-lg sm:bottom-6 ${styles}`}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <p className="text-sm font-semibold">{toast.text}</p>
      <button
        type="button"
        onClick={dismissToast}
        aria-label="Dismiss notification"
        className="ml-auto rounded-lg p-1 hover:bg-black/5"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
