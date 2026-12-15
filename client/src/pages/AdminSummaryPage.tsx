import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { PriorityBadge } from "../components/Badges";
import { api } from "../lib/api";
import { formatDateTime } from "../lib/format";

function StatCard({
  label,
  value,
  hint,
  to,
  tone = "default",
}: {
  label: string;
  value: number;
  hint?: string;
  to: string;
  tone?: "default" | "danger";
}) {
  return (
    <Link
      to={to}
      className={`block rounded-lg border bg-white p-5 hover:shadow-sm ${
        tone === "danger" && value > 0 ? "border-red-200" : "border-slate-200"
      }`}
    >
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div
        className={`mt-1 text-3xl font-semibold tabular-nums ${
          tone === "danger" && value > 0 ? "text-red-600" : "text-slate-900"
        }`}
      >
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </Link>
  );
}

export function AdminSummaryPage() {
  const summary = useQuery({ queryKey: ["summary"], queryFn: api.summary, refetchInterval: 60_000 });

  if (summary.isPending) return <p className="text-sm text-slate-500">Loading summary…</p>;
  if (summary.isError) return <p className="text-sm text-red-600">{summary.error.message}</p>;

  const { counts, byPriority, organization, generatedAt } = summary.data;

  return (
    <div>
      <h1 className="text-lg font-semibold">SLA summary</h1>
      <p className="mt-1 text-sm text-slate-500">
        {organization?.name} · {counts.total} tickets · updated {formatDateTime(generatedAt)}
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Open"
          value={counts.open}
          hint="Open + In Progress"
          to="/tickets"
        />
        <StatCard
          label="Breached"
          value={counts.breached}
          hint={`${counts.breachedActive} still open`}
          to="/tickets?breached=true"
          tone="danger"
        />
        <StatCard
          label="Resolved"
          value={counts.resolved}
          hint="Resolved + Closed"
          to="/tickets"
        />
      </div>

      <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2 font-medium">Priority</th>
              <th className="px-4 py-2 font-medium">Response SLA</th>
              <th className="px-4 py-2 text-right font-medium">Open</th>
              <th className="px-4 py-2 text-right font-medium">Breached</th>
              <th className="px-4 py-2 text-right font-medium">Resolved</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {byPriority.map((row) => (
              <tr key={row.priority}>
                <td className="px-4 py-2.5">
                  <PriorityBadge priority={row.priority} />
                </td>
                <td className="px-4 py-2.5 text-slate-600">
                  {{ critical: "2 hours", high: "8 hours", medium: "24 hours", low: "72 hours" }[row.priority]}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">{row.open}</td>
                <td
                  className={`px-4 py-2.5 text-right tabular-nums ${
                    row.breached > 0 ? "font-semibold text-red-600" : ""
                  }`}
                >
                  {row.breached}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">{row.resolved}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        A ticket is breached when its first response came after the deadline, or when it is still
        waiting and the deadline has passed.
      </p>
    </div>
  );
}
