import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CircleCheck, CircleDot, Ticket, TriangleAlert } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { PriorityBadge } from "../components/Badges";
import { Card, cx, PageHeader, Skeleton } from "../components/ui";
import { api } from "../lib/api";
import { formatDateTime, SLA_HOURS } from "../lib/format";
import { ease, itemVariants, listVariants } from "../lib/motion";
import { useCountUp } from "../lib/useCountUp";

const TONES = {
  slate: { icon: "bg-slate-100 text-slate-600", value: "text-slate-900" },
  sky: { icon: "bg-sky-50 text-sky-700", value: "text-slate-900" },
  red: { icon: "bg-red-50 text-red-600", value: "text-red-600" },
  emerald: { icon: "bg-emerald-50 text-emerald-700", value: "text-slate-900" },
};

function StatCard({
  label,
  value,
  hint,
  to,
  icon,
  tone,
}: {
  label: string;
  value: number;
  hint: string;
  to: string;
  icon: ReactNode;
  tone: keyof typeof TONES;
}) {
  const display = useCountUp(value);
  const t = TONES[tone === "red" && value === 0 ? "slate" : tone];
  return (
    <motion.div variants={itemVariants} whileHover={{ y: -3 }} transition={{ type: "spring", stiffness: 400, damping: 25 }}>
      <Link
        to={to}
        className="group block rounded-lg border border-slate-200/80 bg-white p-5 shadow-card transition-shadow hover:shadow-lift"
      >
        <div className="flex items-center justify-between">
          <span className={cx("grid size-9 place-items-center rounded-lg", t.icon)}>{icon}</span>
          <ArrowUpRight className="size-4 text-slate-300 transition-colors group-hover:text-brand-500" />
        </div>
        <div className={cx("mt-4 text-3xl font-semibold tracking-tight tabular-nums", t.value)}>{display}</div>
        <div className="mt-1 text-sm font-medium text-slate-700">{label}</div>
        <div className="text-xs text-slate-500">{hint}</div>
      </Link>
    </motion.div>
  );
}

/** Share of tickets that met their SLA, as a big number and a split bar. */
function Compliance({ total, breached }: { total: number; breached: number }) {
  const percent = total ? Math.round(((total - breached) / total) * 100) : 100;
  const display = useCountUp(percent);
  const tone = percent >= 90 ? "text-emerald-700" : percent >= 70 ? "text-amber-600" : "text-red-600";
  return (
    <Card className="p-6">
      <p className="text-sm font-medium text-slate-900">SLA compliance</p>
      <p className={cx("mt-3 text-5xl font-semibold tracking-tight tabular-nums", tone)}>{display}%</p>
      <p className="mt-1 text-sm text-slate-500">
        {total - breached} of {total} tickets got a response on time.
      </p>
      <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-sm">
        <motion.div
          className="bg-emerald-600"
          initial={{ width: 0 }}
          animate={{ width: `${percent}%` }}
          transition={{ ...ease, duration: 0.9 }}
        />
        <motion.div
          className="bg-red-500"
          initial={{ width: 0 }}
          animate={{ width: `${100 - percent}%` }}
          transition={{ ...ease, duration: 0.9 }}
        />
      </div>
      <div className="mt-2 flex justify-between text-xs text-slate-500">
        <span>On time</span>
        <span>Breached</span>
      </div>
    </Card>
  );
}

function SummarySkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-36 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-lg" />
    </div>
  );
}

export function AdminSummaryPage() {
  const summary = useQuery({ queryKey: ["summary"], queryFn: api.summary, refetchInterval: 60_000 });

  if (summary.isPending) return <SummarySkeleton />;
  if (summary.isError) return <p className="text-sm text-red-600">{summary.error.message}</p>;

  const { counts, byPriority, organization, generatedAt } = summary.data;

  return (
    <div>
      <PageHeader
        title="SLA summary"
        subtitle={
          <>
            {organization?.name} · updated {formatDateTime(generatedAt)}
          </>
        }
      />

      <motion.div
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        variants={listVariants}
        initial="initial"
        animate="enter"
      >
        <StatCard label="Total tickets" value={counts.total} hint="All statuses" to="/tickets" icon={<Ticket className="size-4" />} tone="slate" />
        <StatCard label="Open" value={counts.open} hint="Open + In Progress" to="/tickets" icon={<CircleDot className="size-4" />} tone="sky" />
        <StatCard
          label="Breached"
          value={counts.breached}
          hint={`${counts.breachedActive} still unresolved`}
          to="/tickets?breached=true"
          icon={<TriangleAlert className="size-4" />}
          tone="red"
        />
        <StatCard label="Resolved" value={counts.resolved} hint="Resolved + Closed" to="/tickets" icon={<CircleCheck className="size-4" />} tone="emerald" />
      </motion.div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[300px_1fr]">
        <Compliance total={counts.total} breached={counts.breached} />

        <Card className="overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">By priority</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="px-5 py-2.5 font-medium">Priority</th>
                  <th className="px-3 py-2.5 font-medium">Target</th>
                  <th className="px-3 py-2.5 text-right font-medium">Open</th>
                  <th className="px-3 py-2.5 text-right font-medium">Resolved</th>
                  <th className="px-3 py-2.5 text-right font-medium">Breached</th>
                  <th className="w-40 px-5 py-2.5 font-medium">Breach rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {byPriority.map((row, i) => {
                  const total = row.open + row.resolved;
                  const rate = total ? row.breached / total : 0;
                  return (
                    <motion.tr
                      key={row.priority}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ ...ease, delay: 0.15 + i * 0.05 }}
                    >
                      <td className="px-5 py-3">
                        <PriorityBadge priority={row.priority} />
                      </td>
                      <td className="px-3 py-3 text-slate-500">{SLA_HOURS[row.priority]}h</td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.open}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.resolved}</td>
                      <td
                        className={cx(
                          "px-3 py-3 text-right tabular-nums",
                          row.breached > 0 && "font-semibold text-red-600",
                        )}
                      >
                        {row.breached}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-100">
                            <motion.div
                              className="h-full bg-red-500"
                              initial={{ width: 0 }}
                              animate={{ width: `${rate * 100}%` }}
                              transition={{ ...ease, duration: 0.8, delay: 0.25 + i * 0.05 }}
                            />
                          </div>
                          <span className="w-9 text-right text-xs text-slate-500 tabular-nums">
                            {Math.round(rate * 100)}%
                          </span>
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
            A ticket is breached when its first response came after the deadline, or when it is still waiting
            and the deadline has passed.
          </p>
        </Card>
      </div>
    </div>
  );
}
