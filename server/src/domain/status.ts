import type { Status } from "../models/Ticket.js";

/**
 * Allowed moves between statuses. Resolved can be reopened to In Progress;
 * Closed is final. Any move out of Open counts as the first response.
 */
export const TRANSITIONS: Record<Status, readonly Status[]> = {
  open: ["in_progress", "resolved", "closed"],
  in_progress: ["open", "resolved"],
  resolved: ["in_progress", "closed"],
  closed: [],
};

export function canTransition(from: Status, to: Status): boolean {
  return TRANSITIONS[from].includes(to);
}
