import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, LayoutDashboard, LogOut, Plus, Ticket } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useOutlet } from "react-router-dom";
import { api } from "../lib/api";
import { ME_KEY, useMe } from "../lib/auth";
import { pageVariants, spring } from "../lib/motion";
import { ConfirmDialog } from "./ConfirmDialog";
import { Logo } from "./Logo";
import { toast } from "./Toast";
import { Avatar, cx } from "./ui";

export function Layout() {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const outlet = useOutlet();

  const [confirmLogout, setConfirmLogout] = useState(false);
  // Optimistic: leave right away; the cookie is cleared in the background.
  const logout = useMutation({
    mutationFn: api.logout,
    onMutate: () => {
      setConfirmLogout(false);
      navigate("/login", { replace: true });
      queryClient.clear();
      queryClient.setQueryData(ME_KEY, null);
      toast("Signed out", "info");
    },
    onError: () => toast("Sign-out may not have finished. Close the tab to be sure.", "error"),
  });

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  if (!me) return null;
  const isAdmin = me.user.role === "admin";
  const path = location.pathname;

  const items = [
    {
      to: "/tickets",
      label: "Tickets",
      icon: Ticket,
      active: path === "/tickets" || (path.startsWith("/tickets/") && path !== "/tickets/new"),
    },
    { to: "/tickets/new", label: "New ticket", icon: Plus, active: path === "/tickets/new" },
    ...(isAdmin ? [{ to: "/admin", label: "SLA summary", icon: LayoutDashboard, active: path === "/admin" }] : []),
  ];

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/75 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:gap-6 sm:px-6">
          <Link to="/tickets" className="flex shrink-0 items-center gap-2.5">
            <motion.span whileHover={{ rotate: -8, scale: 1.05 }} transition={spring}>
              <Logo className="size-8" />
            </motion.span>
            <span className="hidden leading-tight md:block">
              <span className="block text-sm font-semibold text-slate-900">Helpdesk</span>
              <span className="flex items-center gap-1 text-xs text-slate-500">
                <Building2 className="size-3" />
                {me.organization?.name}
              </span>
            </span>
          </Link>

          <nav className="flex items-center gap-1" aria-label="Main">
            {items.map(({ to, label, icon: Icon, active }) => (
              <Link
                key={to}
                to={to}
                aria-current={active ? "page" : undefined}
                className="relative rounded-lg px-3 py-2 text-sm font-medium"
              >
                {active && (
                  <motion.span
                    layoutId="nav-pill"
                    className="absolute inset-0 rounded-lg bg-brand-50 ring-1 ring-brand-100"
                    transition={spring}
                  />
                )}
                <span
                  className={cx(
                    "relative flex items-center gap-2 transition-colors",
                    active ? "text-brand-700" : "text-slate-500 hover:text-slate-900",
                  )}
                >
                  <Icon className="size-4" />
                  <span className="hidden sm:inline">{label}</span>
                </span>
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right leading-tight sm:block">
              <div className="text-sm font-medium text-slate-900">{me.user.name}</div>
              <div className="text-xs text-slate-500">
                {isAdmin ? "Admin" : "Agent"}
                <span className="md:hidden"> · {me.organization?.name}</span>
              </div>
            </div>
            <Avatar name={me.user.name} className="size-9" />
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => setConfirmLogout(true)}
              disabled={logout.isPending}
              className="grid size-9 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="size-4" />
            </motion.button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={path} variants={pageVariants} initial="initial" animate="enter" exit="exit">
            {outlet}
          </motion.div>
        </AnimatePresence>
      </main>

      <ConfirmDialog
        open={confirmLogout}
        tone="neutral"
        icon={<LogOut className="size-5" />}
        title="Sign out?"
        description={`You're signed in as ${me.user.name} (${me.organization?.name ?? "your organisation"}). You'll need to sign in again to see tickets.`}
        confirmLabel="Sign out"
        loading={logout.isPending}
        onConfirm={() => logout.mutate()}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
}
