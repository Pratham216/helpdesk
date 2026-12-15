import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArrowLeft,
  Check,
  CircleCheck,
  History,
  Play,
  RotateCcw,
  SearchX,
  Sparkles,
  Timer,
  Trash2,
  Undo2,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PriorityBadge, SlaBadge, StatusBadge } from "../components/Badges";
import { CATEGORY_ICON } from "../components/CategoryIcon";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { updateToast, useToast } from "../components/Toast";
import { Avatar, Button, buttonClass, Card, cx, Skeleton } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useMe } from "../lib/auth";
import {
  CATEGORY_LABEL,
  formatDateTime,
  formatDuration,
  PRIORITY_LABEL,
  SLA_HOURS,
  STATUS_LABEL,
  timeAgo,
} from "../lib/format";
import { ease, spring } from "../lib/motion";
import { type Status, STATUSES, type Ticket } from "../lib/types";
import { removeFromLists, restore, snapshot, TRANSITIONS, updateInLists, withStatus } from "../lib/optimistic";
import { useNow } from "../lib/useNow";

const FORWARD: Partial<Record<Status, Status>> = { open: "in_progress", in_progress: "resolved", resolved: "closed" };

function action(from: Status, to: Status): { label: string; icon: ReactNode } {
  if (to === "in_progress")
    return from === "resolved"
      ? { label: "Reopen", icon: <RotateCcw className="size-4" /> }
      : { label: "Start work", icon: <Play className="size-4" /> };
  if (to === "open") return { label: "Back to Open", icon: <Undo2 className="size-4" /> };
  if (to === "resolved") return { label: "Resolve", icon: <CircleCheck className="size-4" /> };
  return { label: "Close", icon: <Archive className="size-4" /> };
}

/** Open → In Progress → Resolved → Closed as four segments that fill in. */
function StatusStepper({ status }: { status: Status }) {
  const current = STATUSES.indexOf(status);
  return (
    <ol className="grid grid-cols-4 gap-2">
      {STATUSES.map((s, i) => {
        const reached = i <= current;
        return (
          <li key={s}>
            <div className="h-1.5 overflow-hidden rounded-sm bg-slate-100">
              <motion.div
                className="h-full bg-brand-600"
                initial={false}
                animate={{ width: reached ? "100%" : "0%" }}
                transition={{ ...ease, duration: 0.4, delay: reached ? i * 0.08 : 0 }}
              />
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs">
              {i < current && <Check className="size-3.5 text-brand-600" />}
              <span className={cx("font-medium", i === current ? "text-slate-900" : reached ? "text-slate-600" : "text-slate-400")}>
                {STATUS_LABEL[s]}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-900">{children}</dd>
    </div>
  );
}

function SlaCard({ t, now }: { t: Ticket; now: number }) {
  const due = new Date(t.sla.responseDueAt).getTime();
  const responded = t.sla.firstRespondedAt ? new Date(t.sla.firstRespondedAt).getTime() : null;
  const waiting = responded === null;
  const remaining = due - now;
  const total = SLA_HOURS[t.priority] * 3_600_000;
  const used = waiting ? Math.min(1, Math.max(0, 1 - remaining / total)) : 1;

  let headline: ReactNode;
  let tone: "ok" | "warn" | "bad";
  if (!waiting) {
    tone = t.sla.breached ? "bad" : "ok";
    headline = t.sla.breached ? `Responded ${formatDuration(responded - due)} late` : "Responded in time";
  } else if (remaining < 0) {
    tone = "bad";
    headline = `${formatDuration(remaining)} overdue`;
  } else {
    tone = remaining / total < 0.25 ? "warn" : "ok";
    headline = `${formatDuration(remaining)} left`;
  }

  const toneClass = { ok: "bg-emerald-600", warn: "bg-amber-500", bad: "bg-red-600" }[tone];

  return (
    <Card className="overflow-hidden">
      <div className={cx("h-1", toneClass)} />
      <div className="p-5">
        <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-slate-500 uppercase">
          <Timer className="size-3.5" /> Response SLA
        </div>
        <motion.p
          key={headline?.toString()}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className={cx(
            "mt-2 text-2xl font-semibold tracking-tight",
            tone === "bad" ? "text-red-600" : tone === "warn" ? "text-amber-600" : "text-slate-900",
          )}
        >
          {headline}
        </motion.p>
        <p className="mt-0.5 text-sm text-slate-500">
          {PRIORITY_LABEL[t.priority]} priority · {SLA_HOURS[t.priority]}h target
        </p>
        {waiting && (
          <div className="mt-4 h-1.5 overflow-hidden rounded-sm bg-slate-100">
            <motion.div
              className={cx("h-full", toneClass)}
              initial={{ width: 0 }}
              animate={{ width: `${used * 100}%` }}
              transition={{ ...ease, duration: 0.9 }}
            />
          </div>
        )}
        <dl className="mt-3 divide-y divide-slate-100">
          <Detail label="Due">{formatDateTime(t.sla.responseDueAt)}</Detail>
          <Detail label="First response">
            {t.sla.firstRespondedAt ? formatDateTime(t.sla.firstRespondedAt) : <span className="text-slate-400">Waiting</span>}
          </Detail>
        </dl>
      </div>
    </Card>
  );
}

function AiCard({ t }: { t: Ticket }) {
  if (!t.aiSuggestion) return null;
  const s = t.aiSuggestion;
  const kept = s.category === t.category && s.priority === t.priority;
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-slate-500 uppercase">
        <Sparkles className="size-3.5 text-brand-600" /> AI triage
      </div>
      <p className="mt-2 text-sm text-slate-700">
        Suggested <span className="font-medium">{CATEGORY_LABEL[s.category]}</span> ·{" "}
        <span className="font-medium">{PRIORITY_LABEL[s.priority]}</span>
      </p>
      <p className={cx("mt-1 text-xs", kept ? "text-emerald-600" : "text-amber-600")}>
        {kept ? "Agent kept the suggestion" : "Agent changed it when creating the ticket"}
      </p>
    </Card>
  );
}

function DetailSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-40 w-full rounded-lg" />
        <Skeleton className="h-32 w-full rounded-lg" />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-48 w-full rounded-lg" />
        <Skeleton className="h-56 w-full rounded-lg" />
      </div>
    </div>
  );
}

export function TicketDetailPage() {
  const { id = "" } = useParams();
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const now = useNow(15_000);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const ticket = useQuery({ queryKey: ["ticket", id], queryFn: () => api.getTicket(id) });

  const refreshRelated = () => {
    queryClient.invalidateQueries({ queryKey: ["tickets"] });
    queryClient.invalidateQueries({ queryKey: ["summary"] });
  };

  // Optimistic: the ticket, its history and every cached list change at once;
  // the server's answer then replaces them, or the snapshot is restored on error.
  const setStatus = useMutation({
    mutationFn: ({ to }: { to: Status; undo?: boolean }) => api.setStatus(id, to),
    onMutate: async ({ to }) => {
      await queryClient.cancelQueries({ queryKey: ["ticket", id] });
      await queryClient.cancelQueries({ queryKey: ["tickets"] });
      const snap = snapshot(queryClient, id);
      const current = snap.ticket?.ticket;
      if (current) {
        const next = withStatus(current, to, me?.user);
        queryClient.setQueryData(["ticket", id], { ticket: next });
        updateInLists(queryClient, id, (t) => ({ ...t, status: next.status, sla: next.sla, updatedAt: next.updatedAt }));
      }
      return { snap, from: current?.status };
    },
    onSuccess: (data, { to, undo }, ctx) => {
      queryClient.setQueryData(["ticket", id], { ticket: data.ticket });
      const from = ctx?.from;
      if (undo) {
        toast(`Undone: back to ${STATUS_LABEL[to]}`, "info");
      } else if (from && TRANSITIONS[to].includes(from)) {
        toast(`Moved to ${STATUS_LABEL[to]}`, "success", {
          action: { label: "Undo", onClick: () => setStatus.mutate({ to: from, undo: true }) },
        });
      } else {
        toast(`Moved to ${STATUS_LABEL[to]}`);
      }
    },
    onError: (err, { to }, ctx) => {
      if (ctx) restore(queryClient, id, ctx.snap);
      toast(`Couldn't move to ${STATUS_LABEL[to]}: ${err.message}`, "error");
    },
    onSettled: () => {
      // A conflict means someone else changed it: the refetch shows the latest.
      queryClient.invalidateQueries({ queryKey: ["ticket", id] });
      refreshRelated();
    },
  });

  // Optimistic delete: leave the page and drop it from lists right away.
  const remove = useMutation({
    mutationFn: () => api.deleteTicket(id),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ["tickets"] });
      const snap = snapshot(queryClient, id);
      removeFromLists(queryClient, id);
      setConfirmDelete(false);
      const toastId = toast("Deleting ticket…", "loading");
      navigate("/tickets", { replace: true });
      return { snap, toastId };
    },
    onSuccess: (_d, _v, ctx) => {
      queryClient.removeQueries({ queryKey: ["ticket", id] });
      if (ctx) updateToast(ctx.toastId, "Ticket deleted", "success");
    },
    onError: (err, _v, ctx) => {
      if (!ctx) return;
      restore(queryClient, id, ctx.snap);
      updateToast(ctx.toastId, `Couldn't delete: ${err.message}. It's back in the list.`, "error");
    },
    onSettled: refreshRelated,
  });

  if (ticket.isPending) return <DetailSkeleton />;
  if (ticket.isError) {
    const notFound = ticket.error instanceof ApiError && ticket.error.status === 404;
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-lg bg-slate-100 text-slate-400">
          <SearchX className="size-6" />
        </div>
        <h1 className="mt-4 text-base font-semibold">
          {notFound ? "Ticket not found in your organisation" : "Could not load this ticket"}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {notFound
            ? "It may have been deleted, or it belongs to another organisation."
            : ticket.error.message}
        </p>
        <Link to="/tickets" className={buttonClass("secondary", "md", "mt-6")}>
          <ArrowLeft className="size-4" /> Back to tickets
        </Link>
      </Card>
    );
  }

  const t = ticket.data.ticket;
  const isAdmin = me?.user.role === "admin";
  const busy = setStatus.isPending || remove.isPending;
  const CategoryIcon = CATEGORY_ICON[t.category];
  const history = [...t.statusHistory].reverse();

  return (
    <div>
      <Link
        to="/tickets"
        className="group mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" /> All tickets
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight break-words text-slate-900">{t.subject}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusBadge status={t.status} />
              <PriorityBadge priority={t.priority} />
              <SlaBadge sla={t.sla} priority={t.priority} now={now} showBar={false} />
              <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                <CategoryIcon className="size-3" /> {CATEGORY_LABEL[t.category]}
              </span>
            </div>
          </div>

          <Card className="p-6">
            <StatusStepper status={t.status} />
          </Card>

          <Card>
            <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-4">
              <Avatar name={t.createdBy?.name ?? "?"} className="size-9" />
              <div className="text-sm leading-tight">
                <div className="font-medium text-slate-900">{t.createdBy?.name ?? "Unknown"}</div>
                <div className="text-xs text-slate-500">
                  opened this {timeAgo(t.createdAt, now)} · {formatDateTime(t.createdAt)}
                </div>
              </div>
            </div>
            <p className="px-6 py-5 text-sm leading-relaxed whitespace-pre-wrap text-slate-700">{t.description}</p>
          </Card>

          <Card className="p-6">
            <h2 className="text-sm font-semibold text-slate-900">Actions</h2>
            {t.allowedTransitions.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">This ticket is closed. No further changes.</p>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                <AnimatePresence mode="popLayout" initial={false}>
                  {t.allowedTransitions.map((to) => {
                    const { label, icon } = action(t.status, to);
                    const primary = FORWARD[t.status] === to;
                    return (
                      <motion.div
                        key={`${t.status}-${to}`}
                        layout
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={spring}
                      >
                        <Button
                          variant={primary ? "primary" : "secondary"}
                          disabled={busy}
                          icon={icon}
                          onClick={() => setStatus.mutate({ to })}
                        >
                          {label}
                        </Button>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}

            {isAdmin && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
                <div>
                  <p className="text-sm font-medium text-slate-900">Delete ticket</p>
                  <p className="text-xs text-slate-500">Admins only. This cannot be undone.</p>
                </div>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={busy}
                  icon={<Trash2 className="size-3.5" />}
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete
                </Button>
              </div>
            )}
          </Card>
        </div>

        <aside className="space-y-6">
          <SlaCard t={t} now={now} />
          <AiCard t={t} />

          <Card className="p-5">
            <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-slate-500 uppercase">
              <History className="size-3.5" /> Status history
            </div>
            <ol className="relative mt-4 space-y-4 before:absolute before:top-2 before:bottom-2 before:left-[5.5px] before:w-px before:bg-slate-200">
              <AnimatePresence initial={false}>
                {history.map((h, i) => (
                  <motion.li
                    key={`${h.changedAt}-${h.to}`}
                    layout
                    initial={{ opacity: 0, x: -8, height: 0 }}
                    animate={{ opacity: 1, x: 0, height: "auto" }}
                    transition={ease}
                    className="relative pl-6 text-sm"
                  >
                    <span
                      className={cx(
                        "absolute top-1.5 left-0.5 size-2 rounded-[2px] ring-4 ring-white",
                        i === 0 ? "bg-brand-600" : "bg-slate-300",
                      )}
                    />
                    <div className="text-slate-900">
                      {h.from ? (
                        <>
                          <span className="text-slate-500">{STATUS_LABEL[h.from]} →</span>{" "}
                          <span className="font-medium">{STATUS_LABEL[h.to]}</span>
                        </>
                      ) : (
                        <span className="font-medium">Created as {STATUS_LABEL[h.to]}</span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {h.changedBy?.name ?? "Unknown"} · {formatDateTime(h.changedAt)}
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          </Card>

          <Card className="px-5 py-2">
            <dl className="divide-y divide-slate-100">
              <Detail label="Category">{CATEGORY_LABEL[t.category]}</Detail>
              <Detail label="Created">{formatDateTime(t.createdAt)}</Detail>
              {t.resolvedAt && <Detail label="Resolved">{formatDateTime(t.resolvedAt)}</Detail>}
              <Detail label="Last update">{timeAgo(t.updatedAt, now)}</Detail>
            </dl>
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this ticket?"
        description={`"${t.subject}" and its history will be permanently removed.`}
        confirmLabel="Delete ticket"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
