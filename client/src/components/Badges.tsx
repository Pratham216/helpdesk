import { CircleCheck, Clock, TriangleAlert } from "lucide-react";
import { motion } from "motion/react";
import { formatDuration, PRIORITY_LABEL, SLA_HOURS, STATUS_LABEL } from "../lib/format";
import type { Priority, Status, Ticket } from "../lib/types";
import { cx } from "./ui";

const pill = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap";

const STATUS_STYLE: Record<Status, { pill: string; dot: string }> = {
  open: { pill: "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200", dot: "bg-sky-500" },
  in_progress: { pill: "bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200", dot: "bg-violet-500" },
  resolved: { pill: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200", dot: "bg-emerald-500" },
  closed: { pill: "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200", dot: "bg-slate-400" },
};

export function StatusBadge({ status }: { status: Status }) {
  const s = STATUS_STYLE[status];
  return (
    <motion.span key={status} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={cx(pill, s.pill)}>
      <span className={cx("size-1.5 rounded-full", s.dot, status === "in_progress" && "animate-pulse")} />
      {STATUS_LABEL[status]}
    </motion.span>
  );
}

const PRIORITY_STYLE: Record<Priority, { pill: string; bars: number; bar: string }> = {
  critical: { pill: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200", bars: 4, bar: "bg-red-500" },
  high: { pill: "bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-200", bars: 3, bar: "bg-orange-500" },
  medium: { pill: "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200", bars: 2, bar: "bg-amber-500" },
  low: { pill: "bg-slate-50 text-slate-600 ring-1 ring-inset ring-slate-200", bars: 1, bar: "bg-slate-400" },
};

/** Priority with a small signal-strength style indicator. */
export function PriorityBadge({ priority }: { priority: Priority }) {
  const p = PRIORITY_STYLE[priority];
  return (
    <span className={cx(pill, p.pill)}>
      <span className="flex h-2.5 items-end gap-[2px]" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={cx("w-[3px] rounded-sm", i <= p.bars ? p.bar : "bg-current opacity-20")}
            style={{ height: `${25 * i}%` }}
          />
        ))}
      </span>
      {PRIORITY_LABEL[priority]}
    </span>
  );
}

/**
 * SLA state. While waiting for a response it shows time left and a bar that
 * drains as the deadline approaches. `now` comes from the caller so it ticks live.
 */
export function SlaBadge({
  sla,
  priority,
  now,
  showBar = true,
}: {
  sla: Ticket["sla"];
  priority: Priority;
  now: number;
  showBar?: boolean;
}) {
  const due = new Date(sla.responseDueAt).getTime();

  if (sla.firstRespondedAt) {
    const late = new Date(sla.firstRespondedAt).getTime() - due;
    return sla.breached ? (
      <span className={cx(pill, "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200")}>
        <TriangleAlert className="size-3" /> Replied {formatDuration(late)} late
      </span>
    ) : (
      <span className={cx(pill, "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200")}>
        <CircleCheck className="size-3" /> SLA met
      </span>
    );
  }

  const remaining = due - now;
  if (remaining < 0) {
    return (
      <span className={cx(pill, "bg-red-600 text-white shadow-sm shadow-red-600/30")}>
        <span className="relative flex size-1.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-75" />
          <span className="relative inline-flex size-1.5 rounded-full bg-white" />
        </span>
        {formatDuration(remaining)} overdue
      </span>
    );
  }

  const total = SLA_HOURS[priority] * 3_600_000;
  const fraction = Math.max(0, Math.min(1, remaining / total));
  const tone = fraction < 0.25 ? "amber" : "slate";

  return (
    <span className="inline-flex flex-col gap-1">
      <span
        className={cx(
          pill,
          tone === "amber"
            ? "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-300"
            : "bg-white text-slate-700 ring-1 ring-inset ring-slate-200",
        )}
      >
        <Clock className="size-3" /> {formatDuration(remaining)} left
      </span>
      {showBar && (
        <span className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
          <motion.span
            className={cx("block h-full rounded-full", tone === "amber" ? "bg-amber-500" : "bg-brand-500")}
            initial={{ width: 0 }}
            animate={{ width: `${fraction * 100}%` }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          />
        </span>
      )}
    </span>
  );
}
