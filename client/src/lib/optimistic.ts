import type { QueryClient } from "@tanstack/react-query";
import type { Me, Status, Ticket } from "./types";

/** Same rules as server/src/domain/status.ts. */
export const TRANSITIONS: Record<Status, Status[]> = {
  open: ["in_progress", "resolved", "closed"],
  in_progress: ["open", "resolved"],
  resolved: ["in_progress", "closed"],
  closed: [],
};

/**
 * What the ticket will look like after a status change, computed in the
 * browser so the UI updates before the server answers. The server's reply
 * replaces it, so small differences don't matter.
 */
export function withStatus(t: Ticket, to: Status, me: Me["user"] | undefined): Ticket {
  const now = new Date().toISOString();
  const firstRespondedAt = t.sla.firstRespondedAt ?? (t.status === "open" && to !== "open" ? now : null);
  const due = new Date(t.sla.responseDueAt).getTime();
  const breached = firstRespondedAt ? new Date(firstRespondedAt).getTime() > due : Date.now() > due;
  return {
    ...t,
    status: to,
    allowedTransitions: TRANSITIONS[to],
    updatedAt: now,
    resolvedAt: to === "resolved" || to === "closed" ? (t.resolvedAt ?? now) : null,
    sla: { ...t.sla, firstRespondedAt, breached, msRemaining: firstRespondedAt ? null : t.sla.msRemaining },
    statusHistory: [
      ...t.statusHistory,
      { from: t.status, to, changedBy: me ? { id: me.id, name: me.name } : null, changedAt: now },
    ],
  };
}

type ListData = { tickets: Ticket[] } | undefined;

/** Snapshot of every cached ticket list and the single ticket, for rollback. */
export function snapshot(qc: QueryClient, id: string) {
  return {
    ticket: qc.getQueryData<{ ticket: Ticket }>(["ticket", id]),
    lists: qc.getQueriesData<{ tickets: Ticket[] }>({ queryKey: ["tickets"] }),
  };
}

export function restore(qc: QueryClient, id: string, snap: ReturnType<typeof snapshot>) {
  if (snap.ticket) qc.setQueryData(["ticket", id], snap.ticket);
  for (const [key, data] of snap.lists) qc.setQueryData(key, data);
}

export function updateInLists(qc: QueryClient, id: string, fn: (t: Ticket) => Ticket) {
  qc.setQueriesData<ListData>({ queryKey: ["tickets"] }, (d) =>
    d ? { tickets: d.tickets.map((t) => (t.id === id ? fn(t) : t)) } : d,
  );
}

export function removeFromLists(qc: QueryClient, id: string) {
  qc.setQueriesData<ListData>({ queryKey: ["tickets"] }, (d) =>
    d ? { tickets: d.tickets.filter((t) => t.id !== id) } : d,
  );
}

/** Puts a new ticket at the top of the unfiltered list, if it's cached. */
export function addToLists(qc: QueryClient, ticket: Ticket) {
  qc.setQueriesData<ListData>({ queryKey: ["tickets", {}] , exact: true }, (d) =>
    d && !d.tickets.some((t) => t.id === ticket.id) ? { tickets: [ticket, ...d.tickets] } : d,
  );
}
