import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { ME_KEY, useMe } from "../lib/auth";

// Synthetic demo accounts (also listed in the README).
const DEMO_ACCOUNTS = [
  { label: "Org A · Admin", email: "admin.a@helpdesk.test" },
  { label: "Org A · Agent", email: "agent.a@helpdesk.test" },
  { label: "Org B · Admin", email: "admin.b@helpdesk.test" },
  { label: "Org B · Agent", email: "agent.b@helpdesk.test" },
];
const DEMO_PASSWORD = "Helpdesk@2026";

export function LoginPage() {
  const me = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/tickets";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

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
    <div className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm">
        <h1 className="text-xl font-semibold">Sign in to Helpdesk</h1>
        <form onSubmit={submit} className="mt-6 space-y-4 rounded-lg border border-slate-200 bg-white p-6">
          <label className="block text-sm">
            <span className="font-medium">Email</span>
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </label>
          {login.isError && (
            <p role="alert" className="text-sm text-red-600">
              {login.error.message}
            </p>
          )}
          <button
            type="submit"
            disabled={login.isPending}
            className="w-full rounded-md bg-slate-900 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {login.isPending ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <div className="mt-6 rounded-lg border border-dashed border-slate-300 p-4 text-sm">
          <p className="font-medium">Demo accounts</p>
          <p className="mt-1 text-xs text-slate-500">
            Synthetic data. Password for all: <code>{DEMO_PASSWORD}</code>
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() => {
                  setEmail(account.email);
                  setPassword(DEMO_PASSWORD);
                }}
                className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-left text-xs hover:bg-slate-50"
              >
                {account.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
