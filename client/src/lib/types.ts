// Mirrors the shapes returned by the API.
export type Role = "admin" | "agent";
export type Priority = "critical" | "high" | "medium" | "low";
export type Status = "open" | "in_progress" | "resolved" | "closed";
export type Category = "hardware" | "software" | "network" | "access" | "billing" | "other";

export const PRIORITIES: Priority[] = ["critical", "high", "medium", "low"];
export const STATUSES: Status[] = ["open", "in_progress", "resolved", "closed"];
export const CATEGORIES: Category[] = ["hardware", "software", "network", "access", "billing", "other"];

export interface Me {
  user: { id: string; name: string; email: string; role: Role };
  organization: { id: string; name: string } | null;
  features: { aiTriage: boolean };
}

export interface UserRef {
  id: string;
  name: string;
}

export interface Ticket {
  id: string;
  subject: string;
  description: string;
  priority: Priority;
  category: Category;
  status: Status;
  createdBy: UserRef | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  sla: {
    responseDueAt: string;
    firstRespondedAt: string | null;
    breached: boolean;
    msRemaining: number | null;
  };
  aiSuggestion: { category: Category; priority: Priority } | null;
  allowedTransitions: Status[];
  statusHistory: { from: Status | null; to: Status; changedBy: UserRef | null; changedAt: string }[];
}

export interface Summary {
  organization: { id: string; name: string } | null;
  generatedAt: string;
  counts: { total: number; open: number; breached: number; breachedActive: number; resolved: number };
  byPriority: { priority: Priority; open: number; breached: number; resolved: number }[];
}

export interface TicketFilters {
  status?: Status;
  priority?: Priority;
  category?: Category;
  breached?: "true" | "false";
  q?: string;
}

export interface NewTicket {
  subject: string;
  description: string;
  priority: Priority;
  category: Category;
  aiSuggestion?: { category: Category; priority: Priority } | null;
}

export interface TriageSuggestion {
  category: Category;
  priority: Priority;
  reason: string;
  description: string;
}
