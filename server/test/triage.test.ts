import request from "supertest";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Suggester } from "../src/ai/triage.js";
import { createGeminiSuggester, parseInteraction } from "../src/ai/triage.js";
import { createApp } from "../src/app.js";
import { seedOrgsAndUsers } from "../src/db/seed.js";
import { Ticket } from "../src/models/Ticket.js";
import { makeTestApp, signedInAs, TEST_JWT_SECRET } from "./helpers.js";

function interaction(text: string, status = "completed") {
  return { status, steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text }] }] };
}

function fakeFetch(...responses: Array<{ status: number; body?: unknown } | Error>) {
  const fn = vi.fn(async () => {
    const next = responses.shift();
    if (!next) throw new Error("no more responses");
    if (next instanceof Error) throw next;
    return new Response(JSON.stringify(next.body ?? {}), { status: next.status });
  });
  return fn as unknown as typeof fetch & typeof fn;
}

const input = { subject: "VPN down for dispatch team", description: "Nobody can connect." };
const goodValue = {
  category: "network",
  priority: "high",
  reason: "Whole team blocked.",
  description: "The VPN is down for the dispatch team and nobody can connect.",
};
const good = JSON.stringify(goodValue);

describe("Gemini suggester", () => {
  it("returns a validated suggestion and sends the key in a header, not the URL", async () => {
    const fetchImpl = fakeFetch({ status: 200, body: interaction(good) });
    const suggest = createGeminiSuggester({ apiKey: "test-key", fetchImpl });
    expect(await suggest(input)).toEqual(goodValue);

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain("test-key");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
    const body = JSON.parse(init.body as string);
    expect(body.store).toBe(false);
    expect(body.response_format.schema.properties.priority.enum).toEqual(["critical", "high", "medium", "low"]);
  });

  it("retries once when Gemini is overloaded", async () => {
    const fetchImpl = fakeFetch({ status: 503 }, { status: 200, body: interaction(good) });
    const suggest = createGeminiSuggester({ apiKey: "k", fetchImpl, retryDelayMs: 1 });
    expect(await suggest(input)).not.toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("returns null instead of throwing on errors, timeouts and bad answers", async () => {
    const cases = [
      fakeFetch({ status: 503 }, { status: 503 }),
      fakeFetch({ status: 401, body: { error: "bad key" } }),
      fakeFetch(new Error("network down")),
      fakeFetch({ status: 200, body: interaction("not json") }),
      fakeFetch({ status: 200, body: interaction(JSON.stringify({ ...goodValue, priority: "urgent" })) }),
      fakeFetch({ status: 200, body: interaction(good, "failed") }),
      fakeFetch({ status: 200, body: interaction(JSON.stringify({ ...goodValue, description: "" })) }),
    ];
    for (const fetchImpl of cases) {
      const suggest = createGeminiSuggester({ apiKey: "k", fetchImpl, retryDelayMs: 1 });
      expect(await suggest(input)).toBeNull();
    }
  });

  it("only reads model_output text", () => {
    expect(parseInteraction({ status: "completed", steps: [{ type: "thought" }] })).toBeNull();
  });
});

describe("POST /api/tickets/suggest", () => {
  let suggester: ReturnType<typeof vi.fn>;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    await seedOrgsAndUsers();
    suggester = vi.fn<Suggester>(async () => ({
      category: "network",
      priority: "high",
      reason: "Team blocked.",
      description: "The VPN is down for the dispatch team.",
    }));
    app = createApp({ jwtSecret: TEST_JWT_SECRET, secureCookies: false, suggester: suggester as unknown as Suggester });
  });

  it("requires a login", async () => {
    expect((await request(app).post("/api/tickets/suggest").send(input)).status).toBe(401);
    expect(suggester).not.toHaveBeenCalled();
  });

  it("returns the suggestion for a signed-in user and reports the feature as on", async () => {
    const agent = await signedInAs(app, "agent.a@helpdesk.test");
    const res = await agent.post("/api/tickets/suggest").send(input);
    expect(res.status).toBe(200);
    expect(res.body.suggestion).toEqual({
      category: "network",
      priority: "high",
      reason: "Team blocked.",
      description: "The VPN is down for the dispatch team.",
    });
    expect((await agent.get("/api/auth/me")).body.features).toEqual({ aiTriage: true });
  });

  it("validates input", async () => {
    const agent = await signedInAs(app, "agent.a@helpdesk.test");
    expect((await agent.post("/api/tickets/suggest").send({ subject: "x" })).status).toBe(400);
  });

  it("answers 503 when the AI gives no usable suggestion", async () => {
    suggester.mockResolvedValueOnce(null);
    const agent = await signedInAs(app, "agent.a@helpdesk.test");
    expect((await agent.post("/api/tickets/suggest").send(input)).status).toBe(503);
  });

  it("is off, with 503, when no AI key is configured", async () => {
    const plain = makeTestApp();
    const agent = await signedInAs(plain, "agent.b@helpdesk.test");
    expect((await agent.post("/api/tickets/suggest").send(input)).status).toBe(503);
    expect((await agent.get("/api/auth/me")).body.features).toEqual({ aiTriage: false });
  });

  it("records the AI suggestion next to what the agent chose", async () => {
    const agent = await signedInAs(app, "agent.a@helpdesk.test");
    const res = await agent.post("/api/tickets").send({
      subject: "VPN down",
      description: "Team blocked",
      priority: "critical", // agent raised it from the suggested "high"
      category: "network",
      aiSuggestion: { category: "network", priority: "high" },
    });
    expect(res.status).toBe(201);
    expect(res.body.ticket.priority).toBe("critical");
    expect(res.body.ticket.aiSuggestion).toEqual({ category: "network", priority: "high" });
    expect((await Ticket.findById(res.body.ticket.id).lean())?.aiSuggestion).toMatchObject({ priority: "high" });
  });

  it("rejects a malformed aiSuggestion", async () => {
    const agent = await signedInAs(app, "agent.a@helpdesk.test");
    const res = await agent.post("/api/tickets").send({
      subject: "VPN down",
      description: "x",
      priority: "high",
      category: "network",
      aiSuggestion: { category: "network", priority: "urgent" },
    });
    expect(res.status).toBe(400);
  });
});
