import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api } from "./api";

export const ME_KEY = ["me"] as const;

export function useMe() {
  return useQuery({ queryKey: ME_KEY, queryFn: api.me, staleTime: 60_000 });
}

function FullPageMessage({ children }: { children: ReactNode }) {
  return <div className="grid min-h-screen place-items-center text-sm text-slate-500">{children}</div>;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe();
  const location = useLocation();
  if (me.isPending) return <FullPageMessage>Loading…</FullPageMessage>;
  if (me.isError) return <FullPageMessage>Could not reach the server.</FullPageMessage>;
  if (!me.data) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const me = useMe();
  if (me.data?.user.role !== "admin") {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Only Admins can see this page.
      </div>
    );
  }
  return <>{children}</>;
}
