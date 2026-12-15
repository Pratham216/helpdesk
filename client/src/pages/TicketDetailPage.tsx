import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PriorityBadge, SlaBadge, StatusBadge } from "../components/Badges";
import { api, ApiError } from "../lib/api";
import { useMe } from "../lib/auth";
import { CATEGORY_LABEL, formatDateTime, STATUS_LABEL } from "../lib/format";
import type { Status, Ticket } from "../lib/types";
import { useNow } from "../lib/useNow";

function actionLabel(from: Status, to: Status): string {
  if (to === "in_progress") return from === "resolved" ? "Reopen" : "Start work";
  if (to === "open") return "Move back to Open";
  if (to === "resolved") return "Resolve";
  return "Close";
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-900">{children}</dd>
    </div>
  );
}

export function TicketDetailPage() {
  const { id = "" } = useParams();
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const now = useNow();

  const ticket = useQuery({ queryKey: ["ticket", id], queryFn: () => api.getTicket(id) });

  const onChanged = (updated: Ticket) => {
    queryClient.setQueryData(["ticket", id], { ticket: updated });
    queryClient.invalidateQueries({ queryKey: ["tickets"] });
    queryClient.invalidateQueries({ queryKey: ["summary"] });
  };

  const setStatus = useMutation({
    mutationFn: (status: Status) => api.setStatus(id, status),
    onSuccess: (data) => onChanged(data.ticket),
    // A conflict means someone else changed it: show the latest version.
    onError: () => queryClient.invalidateQueries({ queryKey: ["ticket", id] }),
  });

  const remove = useMutation({
    mutationFn: () => api.deleteTicket(id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ["ticket", id] });
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      queryClient.invalidateQueries({ queryKey: ["summary"] });
      navigate("/tickets", { replace: true });
    },
  });

  if (ticket.isPending) return <p className="text-sm text-slate-500">Loading ticket…</p>;
  if (ticket.isError) {
    const notFound = ticket.error instanceof ApiError && ticket.error.status === 404;
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <p className="text-sm text-slate-700">
          {notFound ? "Ticket not found in your organisation." : ticket.error.message}
        </p>
        <Link to="/tickets" className="mt-3 inline-block text-sm underline">
          Back to tickets
        </Link>
      </div>
    );
  }

  const t = ticket.data.ticket;
  const isAdmin = me?.user.role === "admin";
  const busy = setStatus.isPending || remove.isPending;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <Link to="/tickets" className="text-sm text-slate-500 hover:underline">
          ← Tickets
        </Link>
        <h1 className="mt-2 text-xl font-semibold">{t.subject}</h1>
        <div className="mt-2 flex flex-wrap gap-2">
          <StatusBadge status={t.status} />
          <PriorityBadge priority={t.priority} />
          <SlaBadge sla={t.sla} now={now} />
        </div>

        <div className="mt-5 rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-sm whitespace-pre-wrap text-slate-800">{t.description}</p>
        </div>

        <div className="mt-5 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold">Actions</h2>
          {t.allowedTransitions.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">This ticket is closed. No further changes.</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {t.allowedTransitions.map((to) => (
                <button
                  key={to}
                  type="button"
                  disabled={busy}
                  onClick={() => setStatus.mutate(to)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
                >
                  {actionLabel(t.status, to)}
                </button>
              ))}
            </div>
          )}
          {setStatus.isError && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {setStatus.error.message}
            </p>
          )}

          {isAdmin && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Delete "${t.subject}"? This cannot be undone.`)) remove.mutate();
                }}
                className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Delete ticket
              </button>
              <span className="ml-3 text-xs text-slate-500">Admins only</span>
              {remove.isError && (
                <p role="alert" className="mt-2 text-sm text-red-600">
                  {remove.error.message}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <aside className="space-y-5">
        <dl className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-white p-5 lg:grid-cols-1">
          <Field label="Category">{CATEGORY_LABEL[t.category]}</Field>
          <Field label="Created by">{t.createdBy?.name ?? "Unknown"}</Field>
          <Field label="Created">{formatDateTime(t.createdAt)}</Field>
          <Field label="Response due">{formatDateTime(t.sla.responseDueAt)}</Field>
          <Field label="First response">
            {t.sla.firstRespondedAt ? formatDateTime(t.sla.firstRespondedAt) : "Waiting"}
          </Field>
          {t.resolvedAt && <Field label="Resolved">{formatDateTime(t.resolvedAt)}</Field>}
        </dl>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold">Status history</h2>
          <ol className="mt-3 space-y-3 border-l border-slate-200 pl-4">
            {[...t.statusHistory].reverse().map((h, i) => (
              <li key={`${h.changedAt}-${i}`} className="relative text-sm">
                <span className="absolute top-1.5 -left-[21px] h-2 w-2 rounded-full bg-slate-400" />
                <div>
                  {h.from ? (
                    <>
                      {STATUS_LABEL[h.from]} → <span className="font-medium">{STATUS_LABEL[h.to]}</span>
                    </>
                  ) : (
                    <span className="font-medium">Created as {STATUS_LABEL[h.to]}</span>
                  )}
                </div>
                <div className="text-xs text-slate-500">
                  {h.changedBy?.name ?? "Unknown"} · {formatDateTime(h.changedAt)}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </div>
  );
}
