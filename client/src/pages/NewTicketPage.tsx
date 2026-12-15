import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { CATEGORY_LABEL, PRIORITY_LABEL } from "../lib/format";
import { CATEGORIES, type Category, type NewTicket, PRIORITIES, type Priority } from "../lib/types";

const SLA_HINT: Record<Priority, string> = {
  critical: "first response within 2 hours",
  high: "first response within 8 hours",
  medium: "first response within 24 hours",
  low: "first response within 72 hours",
};

const inputClass = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";

export function NewTicketPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [form, setForm] = useState<NewTicket>({
    subject: "",
    description: "",
    priority: "medium",
    category: "other",
  });
  const update = <K extends keyof NewTicket>(key: K, value: NewTicket[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const create = useMutation({
    mutationFn: () => api.createTicket(form),
    onSuccess: ({ ticket }) => {
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      queryClient.invalidateQueries({ queryKey: ["summary"] });
      queryClient.setQueryData(["ticket", ticket.id], { ticket });
      navigate(`/tickets/${ticket.id}`);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <div className="max-w-2xl">
      <Link to="/tickets" className="text-sm text-slate-500 hover:underline">
        ← Tickets
      </Link>
      <h1 className="mt-2 text-lg font-semibold">New ticket</h1>

      <form onSubmit={submit} className="mt-4 space-y-4 rounded-lg border border-slate-200 bg-white p-5">
        <label className="block text-sm">
          <span className="font-medium">Subject</span>
          <input
            required
            minLength={3}
            maxLength={200}
            value={form.subject}
            onChange={(e) => update("subject", e.target.value)}
            placeholder="Short summary of the problem"
            className={inputClass}
          />
        </label>

        <label className="block text-sm">
          <span className="font-medium">Description</span>
          <textarea
            required
            rows={5}
            maxLength={5000}
            value={form.description}
            onChange={(e) => update("description", e.target.value)}
            placeholder="What happened, who is affected, any error messages"
            className={inputClass}
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="font-medium">Priority</span>
            <select
              value={form.priority}
              onChange={(e) => update("priority", e.target.value as Priority)}
              className={inputClass}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-slate-500">SLA: {SLA_HINT[form.priority]}</span>
          </label>

          <label className="block text-sm">
            <span className="font-medium">Category</span>
            <select
              value={form.category}
              onChange={(e) => update("category", e.target.value as Category)}
              className={inputClass}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {create.isError && (
          <p role="alert" className="text-sm text-red-600">
            {create.error.message}
          </p>
        )}

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={create.isPending}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {create.isPending ? "Creating…" : "Create ticket"}
          </button>
          <Link to="/tickets" className="rounded-md px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
