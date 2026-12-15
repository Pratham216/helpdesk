import { useMutation, useQueryClient } from "@tanstack/react-query";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useMe } from "../lib/auth";

const navClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-sm font-medium ${
    isActive ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
  }`;

export function Layout() {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const logout = useMutation({
    mutationFn: api.logout,
    onSettled: () => {
      queryClient.clear();
      navigate("/login", { replace: true });
    },
  });

  if (!me) return null;
  const isAdmin = me.user.role === "admin";

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
          <div className="mr-2">
            <div className="text-sm font-semibold">Helpdesk</div>
            <div className="text-xs text-slate-500">{me.organization?.name}</div>
          </div>
          <nav className="flex gap-1">
            <NavLink to="/tickets" end className={navClass}>
              Tickets
            </NavLink>
            <NavLink to="/tickets/new" className={navClass}>
              New ticket
            </NavLink>
            {isAdmin && (
              <NavLink to="/admin" className={navClass}>
                SLA summary
              </NavLink>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <div className="text-right">
              <div className="font-medium">{me.user.name}</div>
              <div className="text-xs text-slate-500">{isAdmin ? "Admin" : "Agent"}</div>
            </div>
            <button
              type="button"
              onClick={() => logout.mutate()}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-slate-700 hover:bg-slate-50"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
