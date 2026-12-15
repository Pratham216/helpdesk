import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, CircleAlert, Clock, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PriorityBadge } from "../components/Badges";
import { CATEGORY_ICON } from "../components/CategoryIcon";
import { updateToast, useToast } from "../components/Toast";
import { Button, buttonClass, Card, cx, inputClass, Label, PageHeader, textareaClass } from "../components/ui";
import { api } from "../lib/api";
import { useMe } from "../lib/auth";
import { CATEGORY_LABEL, formatDateTime, PRIORITY_LABEL, SLA_HOURS } from "../lib/format";
import { ease, spring } from "../lib/motion";
import {
  CATEGORIES,
  type Category,
  type NewTicket,
  PRIORITIES,
  type Priority,
  type TriageSuggestion,
} from "../lib/types";
import { addToLists } from "../lib/optimistic";
import { useNow } from "../lib/useNow";

const PRIORITY_RING: Record<Priority, string> = {
  critical: "ring-red-300 bg-red-50/70",
  high: "ring-orange-300 bg-orange-50/70",
  medium: "ring-amber-300 bg-amber-50/70",
  low: "ring-slate-300 bg-slate-50",
};

/** AI triage: ask Gemini, show the suggestion, let the agent apply or dismiss it. */
function AiSuggest({
  subject,
  description,
  enabled,
  onApply,
  applied,
}: {
  subject: string;
  description: string;
  enabled: boolean;
  onApply: (s: TriageSuggestion) => void;
  applied: TriageSuggestion | null;
}) {
  const [suggestion, setSuggestion] = useState<TriageSuggestion | null>(null);
  const toast = useToast();
  const suggest = useMutation({
    mutationFn: () => api.suggestTriage(subject, description),
    onSuccess: ({ suggestion }) => {
      setSuggestion(suggestion);
      toast("Suggestion ready: review and apply", "info");
    },
    onError: () => toast("AI suggestion unavailable, choose manually", "error"),
  });
  const ready = subject.trim().length >= 3;

  if (!enabled) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-200 px-4 py-3 text-xs text-slate-500">
        <Sparkles className="size-3.5" /> AI suggestions are turned off on this server.
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70">
      <div className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-md bg-brand-700 text-white">
              <Sparkles className="size-4" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-medium text-slate-900">AI triage</p>
              <p className="text-xs text-slate-500">
                {ready ? "Suggest a category and priority from the text." : "Write a subject first."}
              </p>
            </div>
          </div>
          <Button
            variant="ai"
            size="sm"
            disabled={!ready}
            loading={suggest.isPending}
            icon={<Sparkles className="size-3.5" />}
            onClick={() => suggest.mutate()}
          >
            {suggestion ? "Suggest again" : "Suggest"}
          </Button>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {suggest.isPending ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="mt-4 space-y-2">
                <div className="skeleton h-5 w-1/2" />
                <div className="skeleton h-3 w-4/5" />
              </div>
            </motion.div>
          ) : suggest.isError ? (
            <motion.p
              key="error"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-3 flex items-center gap-2 overflow-hidden text-xs text-amber-700"
            >
              <CircleAlert className="size-3.5 shrink-0" />
              {suggest.error.message}
            </motion.p>
          ) : suggestion ? (
            <motion.div
              key={`${suggestion.category}-${suggestion.priority}-${suggestion.reason}`}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={ease}
              className="overflow-hidden"
            >
              {applied === suggestion ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                  <Check className="size-4 text-emerald-600" />
                  <span>
                    Applied <span className="font-medium text-slate-900">{CATEGORY_LABEL[suggestion.category]}</span>{" "}
                    · <span className="font-medium text-slate-900">{PRIORITY_LABEL[suggestion.priority]}</span> and filled
                    in the description. Edit anything below.
                  </span>
                </div>
              ) : (
                <div className="mt-4 rounded-lg border border-slate-200 bg-white p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {(() => {
                        const Icon = CATEGORY_ICON[suggestion.category];
                        return <Icon className="size-3" />;
                      })()}
                      {CATEGORY_LABEL[suggestion.category]}
                    </span>
                    <PriorityBadge priority={suggestion.priority} />
                  </div>
                  <p className="mt-2 text-sm text-slate-600">{suggestion.reason}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="primary" icon={<Check className="size-3.5" />} onClick={() => onApply(suggestion)}>
                      Apply
                    </Button>
                    <Button size="sm" variant="ghost" icon={<X className="size-3.5" />} onClick={() => setSuggestion(null)}>
                      Dismiss
                    </Button>
                    <span className="text-xs text-slate-400">Fills priority, category and description.</span>
                  </div>
                </div>
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function NewTicketPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: me } = useMe();
  const now = useNow(30_000);
  const [form, setForm] = useState<NewTicket>({
    subject: "",
    description: "",
    priority: "medium",
    category: "other",
    aiSuggestion: null,
  });
  const [applied, setApplied] = useState<TriageSuggestion | null>(null);
  const [descFlash, setDescFlash] = useState(0);
  // Briefly highlight the description box after the AI fills it.
  const [flashOn, setFlashOn] = useState(false);
  useEffect(() => {
    if (!descFlash) return;
    setFlashOn(true);
    const id = setTimeout(() => setFlashOn(false), 1200);
    return () => clearTimeout(id);
  }, [descFlash]);
  const update = <K extends keyof NewTicket>(key: K, value: NewTicket[K]) => setForm((f) => ({ ...f, [key]: value }));

  const create = useMutation({
    mutationFn: () => api.createTicket(form),
    onMutate: () => ({ toastId: toast("Creating ticket…", "loading") }),
    onSuccess: ({ ticket }, _v, ctx) => {
      // Show it straight away: cache the ticket and put it at the top of the list.
      queryClient.setQueryData(["ticket", ticket.id], { ticket });
      addToLists(queryClient, ticket);
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      queryClient.invalidateQueries({ queryKey: ["summary"] });
      if (ctx) updateToast(ctx.toastId, `Ticket created · response due in ${SLA_HOURS[ticket.priority]}h`, "success");
      navigate(`/tickets/${ticket.id}`);
    },
    onError: (err, _v, ctx) => {
      if (ctx) updateToast(ctx.toastId, `Couldn't create the ticket: ${err.message}`, "error");
    },
  });

  const applySuggestion = (s: TriageSuggestion) => {
    setApplied(s);
    setForm((f) => ({
      ...f,
      category: s.category,
      priority: s.priority,
      description: s.description.slice(0, 5000),
      // Keep what the AI said, so it can be compared with the final choice.
      aiSuggestion: { category: s.category, priority: s.priority },
    }));
    setDescFlash((n) => n + 1);
    toast("AI suggestion applied", "info");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  const dueAt = new Date(now + SLA_HOURS[form.priority] * 3_600_000).toISOString();

  return (
    <div>
      <Link
        to="/tickets"
        className="group mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" /> All tickets
      </Link>
      <PageHeader title="New ticket" subtitle={`For ${me?.organization?.name ?? "your organisation"}`} />

      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="space-y-6 p-6">
          <label className="block">
            <Label hint={`${form.subject.length}/200`}>Subject</Label>
            <input
              required
              minLength={3}
              maxLength={200}
              autoFocus
              value={form.subject}
              onChange={(e) => update("subject", e.target.value)}
              placeholder="e.g. VPN keeps disconnecting for the dispatch team"
              className={inputClass}
            />
          </label>

          <label className="block">
            <Label hint={`${form.description.length}/5000`}>Description</Label>
            <textarea
              required
              rows={5}
              maxLength={5000}
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
              placeholder="What happened, who is affected, any error messages"
              className={cx(textareaClass, "transition-shadow duration-700", descFlash > 0 && flashOn && "ring-2 ring-brand-500 bg-brand-50/40")}
            />
          </label>

          <AiSuggest
            subject={form.subject}
            description={form.description}
            enabled={Boolean(me?.features?.aiTriage)}
            onApply={applySuggestion}
            applied={applied}
          />

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-700">Priority</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRIORITIES.map((p) => {
                const active = form.priority === p;
                return (
                  <label
                    key={p}
                    className={cx(
                      "relative cursor-pointer rounded-lg p-3 ring-1 transition-colors ring-inset",
                      active ? "ring-transparent" : "ring-slate-200 hover:bg-slate-50",
                    )}
                  >
                    <input
                      type="radio"
                      name="priority"
                      value={p}
                      checked={active}
                      onChange={() => update("priority", p)}
                      className="sr-only"
                    />
                    {active && (
                      <motion.span
                        layoutId="priority-pick"
                        className={cx("absolute inset-0 rounded-lg ring-2 ring-inset", PRIORITY_RING[p])}
                        transition={spring}
                      />
                    )}
                    <span className="relative block text-sm font-medium text-slate-900">{PRIORITY_LABEL[p]}</span>
                    <span className="relative mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <Clock className="size-3" /> {SLA_HOURS[p]}h response
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-700">Category</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CATEGORIES.map((c: Category) => {
                const active = form.category === c;
                const Icon = CATEGORY_ICON[c];
                return (
                  <label
                    key={c}
                    className={cx(
                      "relative flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm ring-1 transition-colors ring-inset",
                      active ? "ring-transparent" : "ring-slate-200 hover:bg-slate-50",
                    )}
                  >
                    <input
                      type="radio"
                      name="category"
                      value={c}
                      checked={active}
                      onChange={() => update("category", c)}
                      className="sr-only"
                    />
                    {active && (
                      <motion.span
                        layoutId="category-pick"
                        className="absolute inset-0 rounded-lg bg-brand-50 ring-2 ring-brand-400 ring-inset"
                        transition={spring}
                      />
                    )}
                    <Icon className={cx("relative size-4", active ? "text-brand-600" : "text-slate-400")} />
                    <span className={cx("relative font-medium", active ? "text-brand-800" : "text-slate-700")}>
                      {CATEGORY_LABEL[c]}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <AnimatePresence>
            {create.isError && (
              <motion.p
                role="alert"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200 ring-inset"
              >
                {create.error.message}
              </motion.p>
            )}
          </AnimatePresence>

          <div className="flex items-center gap-3 border-t border-slate-100 pt-5">
            <Button type="submit" variant="primary" loading={create.isPending}>
              {create.isPending ? "Creating…" : "Create ticket"}
            </Button>
            <Link to="/tickets" className={buttonClass("ghost")}>
              Cancel
            </Link>
          </div>
        </Card>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card className="p-5">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">If created now</p>
            <motion.p
              key={form.priority}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-2 text-lg font-semibold tracking-tight text-slate-900"
            >
              Response due {formatDateTime(dueAt)}
            </motion.p>
            <p className="mt-1 text-sm text-slate-500">
              {PRIORITY_LABEL[form.priority]} priority has a {SLA_HOURS[form.priority]}-hour first-response target.
              Moving the ticket out of Open counts as the first response.
            </p>
          </Card>
          <Card className="p-5 text-sm text-slate-600">
            <p className="font-medium text-slate-900">Tips</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-500">
              <li>Say who is affected and since when.</li>
              <li>Paste exact error messages.</li>
              <li>Only your organisation can see this ticket.</li>
            </ul>
          </Card>
        </aside>
      </form>
    </div>
  );
}
