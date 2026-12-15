import { CircleCheck, Info, LoaderCircle, TriangleAlert, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";

export type Tone = "success" | "error" | "info" | "loading";

export interface ToastOptions {
  /** Optional button in the toast, e.g. Undo. */
  action?: { label: string; onClick: () => void };
  /** Milliseconds; 0 keeps it until dismissed. */
  duration?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
  tone: Tone;
  message: string;
}

// A tiny store so toasts can be raised from anywhere (hooks, query callbacks).
let items: ToastItem[] = [];
const listeners = new Set<(items: ToastItem[]) => void>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();
let nextId = 1;

function emit() {
  for (const l of listeners) l(items);
}

export function dismissToast(id: number) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  items = items.filter((t) => t.id !== id);
  emit();
}

function schedule(t: ToastItem) {
  clearTimeout(timers.get(t.id));
  const duration = t.duration ?? (t.tone === "loading" ? 0 : t.action ? 6000 : t.tone === "error" ? 5000 : 3500);
  if (duration > 0) timers.set(t.id, setTimeout(() => dismissToast(t.id), duration));
}

/** Shows a toast and returns its id. */
export function toast(message: string, tone: Tone = "success", options: ToastOptions = {}): number {
  const item: ToastItem = { id: nextId++, tone, message, ...options };
  items = [...items.slice(-3), item];
  schedule(item);
  emit();
  return item.id;
}

/** Changes an existing toast, e.g. from "Saving…" to "Saved". */
export function updateToast(id: number, message: string, tone: Tone, options: ToastOptions = {}) {
  const existing = items.find((t) => t.id === id);
  if (!existing) return void toast(message, tone, options);
  const item: ToastItem = { id, tone, message, ...options };
  items = items.map((t) => (t.id === id ? item : t));
  schedule(item);
  emit();
}

export function useToast() {
  return toast;
}

const ICON: Record<Tone, ReactNode> = {
  success: <CircleCheck className="size-4 shrink-0 text-emerald-400" />,
  error: <TriangleAlert className="size-4 shrink-0 text-red-400" />,
  info: <Info className="size-4 shrink-0 text-sky-300" />,
  loading: <LoaderCircle className="size-4 shrink-0 animate-spin text-slate-300" />,
};

export function Toaster() {
  const [list, setList] = useState(items);
  useEffect(() => {
    listeners.add(setList);
    return () => void listeners.delete(setList);
  }, []);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4"
    >
      <AnimatePresence initial={false}>
        {list.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96, transition: { duration: 0.15 } }}
            transition={{ type: "spring", stiffness: 500, damping: 34 }}
            role={t.tone === "error" ? "alert" : "status"}
            className="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-lg bg-slate-900 py-2.5 pr-2 pl-3.5 text-sm text-white shadow-pop ring-1 ring-white/15"
          >
            {ICON[t.tone]}
            <span className="min-w-0">{t.message}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action!.onClick();
                  dismissToast(t.id);
                }}
                className="ml-1 shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-brand-300 hover:bg-white/10 hover:text-brand-200"
              >
                {t.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Dismiss"
            >
              <X className="size-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** Kept for compatibility: renders children plus the toaster. */
export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Toaster />
    </>
  );
}
