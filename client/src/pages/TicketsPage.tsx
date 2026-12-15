import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronRight, Inbox, LoaderCircle, Plus, Search, SearchX, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { PriorityBadge, SlaBadge, StatusBadge } from "../components/Badges";
import { CATEGORY_ICON } from "../components/CategoryIcon";
import { buttonClass, Card, cx, EmptyState, inputClass, PageHeader, selectClass, Skeleton } from "../components/ui";
import { api } from "../lib/api";
import { CATEGORY_LABEL, PRIORITY_LABEL, STATUS_LABEL, timeAgo } from "../lib/format";
import { ease, spring } from "../lib/motion";
import { CATEGORIES, PRIORITIES, type Status, STATUSES, type TicketFilters } from "../lib/types";
import { useNow } from "../lib/useNow";

const FILTER_KEYS = ["status", "priority", "category", "breached", "q"] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

const STATUS_TABS: { value: "" | Status; label: string }[] = [
  { value: "", label: "All" },
  ...STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] })),
];

function FilterSelect({
  value,
  onChange,
  allLabel,
  options,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  allLabel: string;
  options: { value: string; label: string }[];
  label: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cx(selectClass, "h-9", value && "bg-brand-50/50 text-brand-800 ring-brand-300")}
    >
      <option value="">{allLabel}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function SkeletonRows() {
  return (
    <div className="divide-y divide-slate-100">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-center gap-6 px-5 py-4">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="hidden h-5 w-24 rounded-full md:block" />
        </div>
      ))}
    </div>
  );
}

export function TicketsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const filters = Object.fromEntries(
    FILTER_KEYS.map((k) => [k, params.get(k) ?? undefined]).filter(([, v]) => v),
  ) as TicketFilters;
  const now = useNow();
  const searchRef = useRef<HTMLInputElement>(null);

  const tickets = useQuery({
    queryKey: ["tickets", filters],
    queryFn: () => api.listTickets(filters),
    refetchInterval: 60_000,
    placeholderData: keepPreviousData, // keep rows on screen while filters change
  });

  const setFilter = (key: FilterKey, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  // Debounce the search box so we don't query on every keystroke.
  const [q, setQ] = useState(params.get("q") ?? "");
  const urlQ = params.get("q") ?? "";
  useEffect(() => {
    if (q === urlQ) return;
    const id = setTimeout(() => setFilter("q", q.trim()), 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  // "/" focuses search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hasFilters = FILTER_KEYS.some((k) => params.get(k));
  const clearFilters = () => {
    setQ("");
    setParams(new URLSearchParams(), { replace: true });
  };
  const status = params.get("status") ?? "";
  const list = tickets.data?.tickets ?? [];
  const breachedCount = list.filter((t) => t.sla.breached).length;

  return (
    <div>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            Tickets
            <AnimatePresence>
              {tickets.isFetching && !tickets.isPending && (
                <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <LoaderCircle className="size-4 animate-spin text-slate-400" />
                </motion.span>
              )}
            </AnimatePresence>
          </span>
        }
        subtitle={
          tickets.data ? (
            <>
              {list.length} {list.length === 1 ? "ticket" : "tickets"}
              {breachedCount > 0 && (
                <>
                  {" · "}
                  <span className="font-medium text-red-600">{breachedCount} breached</span>
                </>
              )}
              {hasFilters && " · filtered"}
            </>
          ) : (
            "Your organisation's support queue"
          )
        }
        actions={
          <Link to="/tickets/new" className={buttonClass("primary")}>
            <Plus className="size-4" /> New ticket
          </Link>
        }
      />

      {/* Status tabs */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex max-w-full overflow-x-auto rounded-xl bg-slate-200/50 p-1" role="tablist" aria-label="Status">
          {STATUS_TABS.map((tab) => {
            const active = status === tab.value;
            return (
              <button
                key={tab.label}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter("status", tab.value)}
                className={cx(
                  "relative shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                  active ? "text-slate-900" : "text-slate-500 hover:text-slate-800",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="status-tab"
                    className="absolute inset-0 rounded-lg bg-white shadow-card"
                    transition={spring}
                  />
                )}
                <span className="relative">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search and filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={searchRef}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search subject…"
            aria-label="Search subject"
            className={cx(inputClass, "h-9 pr-9 pl-9")}
          />
          <kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-slate-200 bg-slate-50 px-1.5 text-[10px] text-slate-400 sm:block">
            /
          </kbd>
        </div>
        <FilterSelect
          label="Priority"
          allLabel="All priorities"
          value={params.get("priority") ?? ""}
          onChange={(v) => setFilter("priority", v)}
          options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))}
        />
        <FilterSelect
          label="Category"
          allLabel="All categories"
          value={params.get("category") ?? ""}
          onChange={(v) => setFilter("category", v)}
          options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
        />
        <FilterSelect
          label="SLA"
          allLabel="Any SLA"
          value={params.get("breached") ?? ""}
          onChange={(v) => setFilter("breached", v)}
          options={[
            { value: "true", label: "Breached" },
            { value: "false", label: "Not breached" },
          ]}
        />
        <AnimatePresence>
          {hasFilters && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              onClick={clearFilters}
              className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="size-3.5" /> Clear
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <Card className="overflow-hidden">
        {tickets.isPending ? (
          <SkeletonRows />
        ) : tickets.isError ? (
          <p className="p-6 text-sm text-red-600">{tickets.error.message}</p>
        ) : list.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={<SearchX className="size-6" />}
              title="No tickets match these filters"
              description="Try a different search or clear the filters."
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "sm")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={<Inbox className="size-6" />}
              title="No tickets yet"
              description="When someone reports a problem it will show up here."
              action={
                <Link to="/tickets/new" className={buttonClass("primary", "sm")}>
                  <Plus className="size-4" /> Create the first ticket
                </Link>
              }
            />
          )
        ) : (
          <>
          {/* Phones: stacked cards */}
          <ul className="divide-y divide-slate-100 md:hidden">
            <AnimatePresence initial={true}>
              {list.map((t, i) => {
                const Icon = CATEGORY_ICON[t.category];
                const urgent = t.sla.breached && !t.sla.firstRespondedAt;
                return (
                  <motion.li
                    key={t.id}
                    layout="position"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0, transition: { ...ease, delay: Math.min(i, 12) * 0.03 } }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    className={cx(urgent && "shadow-[inset_3px_0_0_var(--color-red-500)]")}
                  >
                    <Link to={`/tickets/${t.id}`} className="block px-4 py-3.5 active:bg-slate-50">
                      <div className="flex items-start justify-between gap-3">
                        <span className="font-medium text-slate-900">{t.subject}</span>
                        <span className="shrink-0 text-xs text-slate-400">{timeAgo(t.createdAt, now)}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                        <Icon className="size-3.5 text-slate-400" />
                        {CATEGORY_LABEL[t.category]}
                        <span className="text-slate-300">·</span>
                        {t.createdBy?.name ?? "Unknown"}
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <PriorityBadge priority={t.priority} />
                        <StatusBadge status={t.status} />
                        <SlaBadge sla={t.sla} priority={t.priority} now={now} showBar={false} />
                      </div>
                    </Link>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3 font-medium">Ticket</th>
                  <th className="px-3 py-3 font-medium">Priority</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">SLA</th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap">Created</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <AnimatePresence initial={true}>
                  {list.map((t, i) => {
                    const Icon = CATEGORY_ICON[t.category];
                    const urgent = t.sla.breached && !t.sla.firstRespondedAt;
                    return (
                      <motion.tr
                        key={t.id}
                        layout="position"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0, transition: { ...ease, delay: Math.min(i, 12) * 0.03 } }}
                        exit={{ opacity: 0, transition: { duration: 0.12 } }}
                        onClick={() => navigate(`/tickets/${t.id}`)}
                        className="group cursor-pointer transition-colors hover:bg-brand-50/40"
                      >
                        <td
                          className={cx(
                            "px-5 py-3.5",
                            urgent && "shadow-[inset_3px_0_0_var(--color-red-500)]",
                          )}
                        >
                          <Link
                            to={`/tickets/${t.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="block font-medium text-slate-900 group-hover:text-brand-700"
                          >
                            {t.subject}
                          </Link>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                            <Icon className="size-3.5 text-slate-400" />
                            {CATEGORY_LABEL[t.category]}
                            <span className="text-slate-300">·</span>
                            {t.createdBy?.name ?? "Unknown"}
                          </div>
                        </td>
                        <td className="px-3 py-3.5">
                          <PriorityBadge priority={t.priority} />
                        </td>
                        <td className="px-3 py-3.5">
                          <StatusBadge status={t.status} />
                        </td>
                        <td className="px-3 py-3.5">
                          <SlaBadge sla={t.sla} priority={t.priority} now={now} />
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap text-slate-500">{timeAgo(t.createdAt, now)}</td>
                        <td className="pr-4">
                          <ChevronRight className="size-4 -translate-x-1 text-slate-300 opacity-0 transition-all group-hover:translate-x-0 group-hover:text-brand-500 group-hover:opacity-100" />
                        </td>
                      </motion.tr>
                    );
                  })}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>
    </div>
  );
}
