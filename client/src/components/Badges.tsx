import { formatDuration, PRIORITY_LABEL, STATUS_LABEL } from "../lib/format";
import type { Priority, Status, Ticket } from "../lib/types";

const base = "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap";

const STATUS_STYLE: Record<Status, string> = {
  open: "bg-blue-50 text-blue-700 ring-1 ring-blue-200",
  in_progress: "bg-violet-50 text-violet-700 ring-1 ring-violet-200",
  resolved: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  closed: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
};

const PRIORITY_STYLE: Record<Priority, string> = {
  critical: "bg-red-600 text-white",
  high: "bg-orange-100 text-orange-800",
  medium: "bg-yellow-100 text-yellow-800",
  low: "bg-slate-100 text-slate-700",
};

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`${base} ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <span className={`${base} ${PRIORITY_STYLE[priority]}`}>{PRIORITY_LABEL[priority]}</span>;
}

const HOUR = 3_600_000;

/**
 * SLA state for a ticket. `now` comes from the caller so countdowns update
 * between API refreshes.
 */
export function SlaBadge({ sla, now }: { sla: Ticket["sla"]; now: number }) {
  const due = new Date(sla.responseDueAt).getTime();

  if (sla.firstRespondedAt) {
    return sla.breached ? (
      <span className={`${base} bg-red-50 text-red-700 ring-1 ring-red-200`}>
        Breached · replied {formatDuration(new Date(sla.firstRespondedAt).getTime() - due)} late
      </span>
    ) : (
      <span className={`${base} bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200`}>SLA met</span>
    );
  }

  const remaining = due - now;
  if (remaining < 0) {
    return (
      <span className={`${base} bg-red-600 text-white`}>Breached · {formatDuration(remaining)} overdue</span>
    );
  }
  const atRisk = remaining < HOUR;
  return (
    <span
      className={`${base} ${
        atRisk ? "bg-amber-100 text-amber-800 ring-1 ring-amber-300" : "bg-slate-50 text-slate-700 ring-1 ring-slate-200"
      }`}
    >
      {formatDuration(remaining)} left
    </span>
  );
}
