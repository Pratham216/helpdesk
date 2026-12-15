import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { PriorityBadge, SlaBadge, StatusBadge } from "../components/Badges";
import { api } from "../lib/api";
import { CATEGORY_LABEL, PRIORITY_LABEL, STATUS_LABEL, timeAgo } from "../lib/format";
import { CATEGORIES, PRIORITIES, STATUSES, type TicketFilters } from "../lib/types";
import { useNow } from "../lib/useNow";

const FILTER_KEYS = ["status", "priority", "category", "breached", "q"] as const;

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="text-xs text-slate-500">
      <span className="mb-1 block font-medium">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900"
      >
        <option value="">All</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TicketsPage() {
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(
    FILTER_KEYS.map((k) => [k, params.get(k) ?? undefined]).filter(([, v]) => v),
  ) as TicketFilters;
  const now = useNow();

  const tickets = useQuery({
    queryKey: ["tickets", filters],
    queryFn: () => api.listTickets(filters),
    refetchInterval: 60_000,
  });

  const setFilter = (key: (typeof FILTER_KEYS)[number], value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const hasFilters = FILTER_KEYS.some((k) => params.get(k));

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Tickets</h1>
        <Link
          to="/tickets/new"
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
        >
          New ticket
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="text-xs text-slate-500">
          <span className="mb-1 block font-medium">Search subject</span>
          <input
            type="search"
            value={params.get("q") ?? ""}
            onChange={(e) => setFilter("q", e.target.value)}
            placeholder="e.g. printer"
            className="w-56 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900"
          />
        </label>
        <Select
          label="Status"
          value={params.get("status") ?? ""}
          onChange={(v) => setFilter("status", v)}
          options={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
        />
        <Select
          label="Priority"
          value={params.get("priority") ?? ""}
          onChange={(v) => setFilter("priority", v)}
          options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))}
        />
        <Select
          label="Category"
          value={params.get("category") ?? ""}
          onChange={(v) => setFilter("category", v)}
          options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
        />
        <Select
          label="SLA"
          value={params.get("breached") ?? ""}
          onChange={(v) => setFilter("breached", v)}
          options={[
            { value: "true", label: "Breached" },
            { value: "false", label: "Not breached" },
          ]}
        />
        {hasFilters && (
          <button
            type="button"
            onClick={() => setParams(new URLSearchParams(), { replace: true })}
            className="pb-1.5 text-sm text-slate-600 underline"
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-white">
        {tickets.isPending ? (
          <p className="p-6 text-sm text-slate-500">Loading tickets…</p>
        ) : tickets.isError ? (
          <p className="p-6 text-sm text-red-600">{tickets.error.message}</p>
        ) : tickets.data.tickets.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            {hasFilters ? "No tickets match these filters." : "No tickets yet."}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">Subject</th>
                <th className="px-4 py-2 font-medium">Priority</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">SLA</th>
                <th className="px-4 py-2 font-medium">Category</th>
                <th className="px-4 py-2 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tickets.data.tickets.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5">
                    <Link to={`/tickets/${t.id}`} className="font-medium text-slate-900 hover:underline">
                      {t.subject}
                    </Link>
                    <div className="text-xs text-slate-500">by {t.createdBy?.name ?? "Unknown"}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <PriorityBadge priority={t.priority} />
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={t.status} />
                  </td>
                  <td className="px-4 py-2.5">
                    <SlaBadge sla={t.sla} now={now} />
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{CATEGORY_LABEL[t.category]}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{timeAgo(t.createdAt, now)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
