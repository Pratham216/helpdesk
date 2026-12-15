import type { Me, NewTicket, Status, Summary, Ticket, TicketFilters, TriageSuggestion } from "./types";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: "same-origin",
    ...init,
    headers: init.body ? { "Content-Type": "application/json", ...init.headers } : init.headers,
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, body?.error ?? `Request failed (${res.status})`);
  }
  return body as T;
}

const json = (method: string, data: unknown): RequestInit => ({
  method,
  body: JSON.stringify(data),
});

export const api = {
  /** Returns null when not signed in. */
  me: async (): Promise<Me | null> => {
    try {
      return await request<Me>("/auth/me");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return null;
      throw err;
    }
  },
  login: (email: string, password: string) =>
    request<{ user: Me["user"] }>("/auth/login", json("POST", { email, password })),
  logout: () => request<void>("/auth/logout", { method: "POST" }),

  listTickets: (filters: TicketFilters) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    const qs = params.toString();
    return request<{ tickets: Ticket[] }>(`/tickets${qs ? `?${qs}` : ""}`);
  },
  getTicket: (id: string) => request<{ ticket: Ticket }>(`/tickets/${encodeURIComponent(id)}`),
  suggestTriage: (subject: string, description: string) =>
    request<{ suggestion: TriageSuggestion }>("/tickets/suggest", json("POST", { subject, description })),
  createTicket: (data: NewTicket) => request<{ ticket: Ticket }>("/tickets", json("POST", data)),
  setStatus: (id: string, status: Status) =>
    request<{ ticket: Ticket }>(`/tickets/${encodeURIComponent(id)}/status`, json("PATCH", { status })),
  deleteTicket: (id: string) =>
    request<void>(`/tickets/${encodeURIComponent(id)}`, { method: "DELETE" }),

  summary: () => request<Summary>("/admin/summary"),
};
