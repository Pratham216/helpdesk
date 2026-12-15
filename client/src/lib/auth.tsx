import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Logo } from "../components/Logo";
import { buttonClass, Card } from "../components/ui";
import { api } from "./api";

export const ME_KEY = ["me"] as const;

export function useMe() {
  return useQuery({ queryKey: ME_KEY, queryFn: api.me, staleTime: 60_000 });
}

function FullPage({ children }: { children: ReactNode }) {
  return (
    <div className="app-backdrop grid min-h-screen place-items-center">
      <div className="flex flex-col items-center gap-4 text-sm text-slate-500">{children}</div>
    </div>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe();
  const location = useLocation();
  if (me.isPending) {
    return (
      <FullPage>
        <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 1.2, repeat: Infinity }}>
          <Logo className="size-10" />
        </motion.div>
        Loading your workspace…
      </FullPage>
    );
  }
  if (me.isError) return <FullPage>Could not reach the server. Please refresh.</FullPage>;
  if (!me.data) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const me = useMe();
  if (me.data?.user.role !== "admin") {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <Lock className="size-5" />
        </div>
        <h1 className="mt-4 text-base font-semibold">Only Admins can see this page</h1>
        <p className="mt-1 text-sm text-slate-500">
          The SLA summary is limited to your organisation's Admins.
        </p>
        <Link to="/tickets" className={buttonClass("secondary", "md", "mt-6")}>
          Back to tickets
        </Link>
      </Card>
    );
  }
  return <>{children}</>;
}
