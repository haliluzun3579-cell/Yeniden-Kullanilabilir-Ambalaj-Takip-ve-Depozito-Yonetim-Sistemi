import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

export function ToastStack({ toasts, onDismiss }) {
  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5 w-[min(360px,calc(100vw-2.5rem))]">
      <AnimatePresence>
        {toasts.map((t) => {
          const isErr = t.type === "error";
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[13px] shadow-2xl backdrop-blur-xl ${
                isErr
                  ? "border-rose-500/30 bg-[#140d11]/90 text-rose-200"
                  : "border-emerald-500/30 bg-[#0c1412]/90 text-emerald-200"
              }`}
            >
              {isErr ? (
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              )}
              <span className="flex-1 leading-snug">{t.message}</span>
              <button
                onClick={() => onDismiss(t.id)}
                className="text-zinc-500 hover:text-zinc-200 transition-colors"
                aria-label="Kapat"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
