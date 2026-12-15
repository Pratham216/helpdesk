import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Eye, EyeOff, ShieldCheck, Sparkles, Timer } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Logo } from "../components/Logo";
import { Avatar, Button, cx, inputClass, Label } from "../components/ui";
import { api } from "../lib/api";
import { ME_KEY, useMe } from "../lib/auth";
import { ease, itemVariants, listVariants } from "../lib/motion";

// Synthetic demo accounts (also listed in the README).
const DEMO_ACCOUNTS = [
  { name: "Asha Admin", role: "Admin", org: "Org A", email: "admin.a@helpdesk.test" },
  { name: "Arjun Agent", role: "Agent", org: "Org A", email: "agent.a@helpdesk.test" },
  { name: "Bela Admin", role: "Admin", org: "Org B", email: "admin.b@helpdesk.test" },
  { name: "Bharat Agent", role: "Agent", org: "Org B", email: "agent.b@helpdesk.test" },
];
const DEMO_PASSWORD = "Helpdesk@2026";

const FEATURES = [
  { icon: ShieldCheck, title: "Isolated by organisation", text: "Org A never sees Org B's tickets, even through the API." },
  { icon: Timer, title: "Live SLA timers", text: "Every ticket counts down to its response deadline." },
  { icon: Sparkles, title: "AI triage", text: "Gemini suggests a category and priority; you decide." },
];

function BrandPanel() {
  return (
    <aside className="relative hidden overflow-hidden bg-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
      {/* Slowly drifting colour blobs */}
      <motion.div
        aria-hidden
        className="absolute -top-32 -left-24 size-[28rem] rounded-full bg-brand-600/40 blur-3xl"
        animate={{ x: [0, 40, 0], y: [0, 30, 0] }}
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        aria-hidden
        className="absolute -right-24 -bottom-32 size-[26rem] rounded-full bg-fuchsia-600/25 blur-3xl"
        animate={{ x: [0, -30, 0], y: [0, -40, 0] }}
        transition={{ duration: 16, repeat: Infinity, ease: "easeInOut" }}
      />
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.07] [background-image:linear-gradient(to_right,white_1px,transparent_1px),linear-gradient(to_bottom,white_1px,transparent_1px)] [background-size:40px_40px]"
      />

      <div className="relative flex items-center gap-3">
        <Logo className="size-9" />
        <span className="text-lg font-semibold">Helpdesk</span>
      </div>

      <motion.div className="relative" variants={listVariants} initial="initial" animate="enter">
        <motion.h2 variants={itemVariants} className="max-w-md text-4xl leading-tight font-semibold tracking-tight">
          Support for every team,{" "}
          <span className="bg-gradient-to-r from-brand-300 to-fuchsia-300 bg-clip-text text-transparent">
            kept apart.
          </span>
        </motion.h2>
        <motion.p variants={itemVariants} className="mt-4 max-w-md text-slate-400">
          A multi-organisation helpdesk with role-based access, SLA tracking and AI-assisted triage.
        </motion.p>
        <ul className="mt-10 space-y-5">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <motion.li key={title} variants={itemVariants} className="flex gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15">
                <Icon className="size-5 text-brand-200" />
              </span>
              <span>
                <span className="block font-medium">{title}</span>
                <span className="block text-sm text-slate-400">{text}</span>
              </span>
            </motion.li>
          ))}
        </ul>
      </motion.div>

      <p className="relative text-xs text-slate-500">Demo build · synthetic data only</p>
    </aside>
  );
}

export function LoginPage() {
  const me = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/tickets";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const login = useMutation({
    mutationFn: () => api.login(email, password),
    onSuccess: async () => {
      queryClient.clear();
      await queryClient.fetchQuery({ queryKey: ME_KEY, queryFn: api.me });
      navigate(from, { replace: true });
    },
  });

  if (me.data) return <Navigate to="/tickets" replace />;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    login.mutate();
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <BrandPanel />

      <main className="app-backdrop flex items-center justify-center px-4 py-12 sm:px-8">
        <motion.div
          className="w-full max-w-md"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...ease, duration: 0.4 }}
        >
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Logo className="size-9" />
            <span className="text-lg font-semibold">Helpdesk</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to your organisation's helpdesk.</p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <label className="block">
              <Label>Email</Label>
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className={inputClass}
              />
            </label>
            <label className="block">
              <Label>Password</Label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={cx(inputClass, "pr-10")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute inset-y-0 right-0 grid w-10 place-items-center text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </label>

            {login.isError && (
              <motion.p
                key={login.submittedAt}
                role="alert"
                initial={{ x: 0 }}
                animate={{ x: [0, -8, 8, -5, 5, 0] }}
                transition={{ duration: 0.4 }}
                className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200 ring-inset"
              >
                {login.error.message}
              </motion.p>
            )}

            <Button
              type="submit"
              variant="primary"
              loading={login.isPending}
              className="h-11 w-full"
            >
              {login.isPending ? "Signing in…" : "Sign in"}
              {!login.isPending && <ArrowRight className="size-4" />}
            </Button>
          </form>

          <div className="mt-10">
            <div className="flex items-center gap-3 text-xs font-medium tracking-wide text-slate-400 uppercase">
              <span className="h-px flex-1 bg-slate-200" />
              Demo accounts
              <span className="h-px flex-1 bg-slate-200" />
            </div>
            <motion.div
              className="mt-4 grid grid-cols-2 gap-2.5"
              variants={listVariants}
              initial="initial"
              animate="enter"
            >
              {DEMO_ACCOUNTS.map((account) => {
                const selected = email === account.email;
                return (
                  <motion.button
                    key={account.email}
                    type="button"
                    variants={itemVariants}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setEmail(account.email);
                      setPassword(DEMO_PASSWORD);
                    }}
                    className={cx(
                      "flex items-center gap-2.5 rounded-xl bg-white p-2.5 text-left shadow-card ring-1 transition-shadow ring-inset hover:shadow-lift",
                      selected ? "ring-2 ring-brand-500" : "ring-slate-200",
                    )}
                  >
                    <Avatar name={account.name} />
                    <span className="min-w-0 leading-tight">
                      <span className="block truncate text-sm font-medium text-slate-900">{account.name}</span>
                      <span className="block text-xs text-slate-500">
                        {account.org} · {account.role}
                      </span>
                    </span>
                  </motion.button>
                );
              })}
            </motion.div>
            <p className="mt-3 text-center text-xs text-slate-400">
              Click an account to fill the form. Password for all:{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-600">{DEMO_PASSWORD}</code>
            </p>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
