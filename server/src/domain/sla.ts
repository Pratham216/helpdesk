import type { Priority } from "../models/Ticket.js";

/** Hours allowed until the first response, by priority. */
export const SLA_HOURS: Record<Priority, number> = {
  critical: 2,
  high: 8,
  medium: 24,
  low: 72,
};

const HOUR_MS = 60 * 60 * 1000;

export function responseDueAt(createdAt: Date, priority: Priority): Date {
  return new Date(createdAt.getTime() + SLA_HOURS[priority] * HOUR_MS);
}

export interface SlaInput {
  responseDueAt: Date;
  firstRespondedAt?: Date | null;
}

/**
 * A ticket breaches its SLA when it got its first response after the deadline,
 * or when it still has no response and the deadline has passed. Once breached
 * it stays breached: responding late does not clear the flag.
 */
export function isBreached(ticket: SlaInput, now: Date = new Date()): boolean {
  const due = ticket.responseDueAt.getTime();
  if (ticket.firstRespondedAt) {
    return ticket.firstRespondedAt.getTime() > due;
  }
  return now.getTime() > due;
}

export interface SlaState {
  responseDueAt: string;
  firstRespondedAt: string | null;
  breached: boolean;
  /** Milliseconds left until the deadline while waiting for a response; null once responded. */
  msRemaining: number | null;
}

export function slaState(ticket: SlaInput, now: Date = new Date()): SlaState {
  return {
    responseDueAt: ticket.responseDueAt.toISOString(),
    firstRespondedAt: ticket.firstRespondedAt?.toISOString() ?? null,
    breached: isBreached(ticket, now),
    msRemaining: ticket.firstRespondedAt
      ? null
      : ticket.responseDueAt.getTime() - now.getTime(),
  };
}
