import type { Toast } from "../../types";

export function ToastContainer({ toasts }: { toasts: Toast[] }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] space-y-2 w-[92vw] max-w-sm pointer-events-none"
    >
      {toasts.map((t, i) => (
        <div
          key={t.id}
          className="px-4 py-2.5 bg-[#111] text-[#FFE066] border-2 border-neutral-900 shadow-[3px_4px_0_rgba(0,0,0,.3)] text-sm font-bold text-center font-typewriter"
          style={{ transform: `rotate(${i % 2 === 0 ? -1.2 : 1.2}deg)` }}
        >
          {t.msg}
        </div>
      ))}
    </div>
  );
}
