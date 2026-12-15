import { useQuery } from "@tanstack/react-query";

async function fetchHealth(): Promise<{ status: string }> {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error(`API returned ${res.status}`);
  return res.json();
}

export function HomePage() {
  const health = useQuery({ queryKey: ["health"], queryFn: fetchHealth });

  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-2xl font-semibold">Helpdesk</h1>
      <p className="mt-2 text-sm text-slate-600">
        API status:{" "}
        {health.isPending
          ? "checking…"
          : health.isError
            ? "unreachable"
            : health.data.status}
      </p>
    </main>
  );
}
