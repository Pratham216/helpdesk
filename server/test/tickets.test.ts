import type TestAgent from "supertest/lib/agent.js";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seedOrgsAndUsers } from "../src/db/seed.js";
import { Ticket } from "../src/models/Ticket.js";
import { makeTestApp, signedInAs } from "./helpers.js";

const app = makeTestApp();
let seeded: Awaited<ReturnType<typeof seedOrgsAndUsers>>;
let agentA: TestAgent;
let adminA: TestAgent;
let agentB: TestAgent;
let adminB: TestAgent;

const newTicket = {
  subject: "Laptop will not boot",
  description: "Black screen after the update.",
  priority: "critical",
  category: "hardware",
};

async function createTicket(as: TestAgent, overrides: Partial<typeof newTicket> = {}) {
  const res = await as.post("/api/tickets").send({ ...newTicket, ...overrides });
  expect(res.status).toBe(201);
  return res.body.ticket as { id: string; [key: string]: unknown };
}

beforeAll(async () => {
  seeded = await seedOrgsAndUsers();
  agentA = await signedInAs(app, "agent.a@helpdesk.test");
  adminA = await signedInAs(app, "admin.a@helpdesk.test");
  agentB = await signedInAs(app, "agent.b@helpdesk.test");
  adminB = await signedInAs(app, "admin.b@helpdesk.test");
});

describe("requests without a login", () => {
  it("are rejected on every ticket and admin endpoint", async () => {
    const id = (await createTicket(agentA)).id;
    const anon = request(app);
    const results = await Promise.all([
      anon.get("/api/tickets"),
      anon.post("/api/tickets").send(newTicket),
      anon.get(`/api/tickets/${id}`),
      anon.patch(`/api/tickets/${id}/status`).send({ status: "in_progress" }),
      anon.delete(`/api/tickets/${id}`),
      anon.get("/api/admin/summary"),
    ]);
    for (const res of results) expect(res.status).toBe(401);
    expect(await Ticket.exists({ _id: id })).toBeTruthy();
  });
});

describe("cross-organisation access is blocked", () => {
  let orgATicketId: string;

  beforeEach(async () => {
    orgATicketId = (await createTicket(agentA, { subject: "Org A private ticket" })).id;
  });

  it("Org B cannot read an Org A ticket by id (404, as if it does not exist)", async () => {
    expect((await agentB.get(`/api/tickets/${orgATicketId}`)).status).toBe(404);
    expect((await adminB.get(`/api/tickets/${orgATicketId}`)).status).toBe(404);
  });

  it("Org B cannot change the status of an Org A ticket", async () => {
    const res = await agentB
      .patch(`/api/tickets/${orgATicketId}/status`)
      .send({ status: "in_progress" });
    expect(res.status).toBe(404);
    const stored = await Ticket.findById(orgATicketId).lean();
    expect(stored?.status).toBe("open");
    expect(stored?.statusHistory).toHaveLength(1);
  });

  it("an Org B Admin cannot delete an Org A ticket", async () => {
    expect((await adminB.delete(`/api/tickets/${orgATicketId}`)).status).toBe(404);
    expect(await Ticket.exists({ _id: orgATicketId })).toBeTruthy();
  });

  it("Org B's ticket list and searches never include Org A tickets", async () => {
    for (const query of ["", "?q=Org%20A", "?breached=false", "?status=open"]) {
      const res = await agentB.get(`/api/tickets${query}`);
      expect(res.status).toBe(200);
      const ids = res.body.tickets.map((t: { id: string }) => t.id);
      expect(ids).not.toContain(orgATicketId);
    }
  });

  it("a ticket cannot be created in another organisation by sending orgId", async () => {
    const res = await agentB
      .post("/api/tickets")
      .send({ ...newTicket, orgId: seeded["org-a"]!.orgId });
    expect(res.status).toBe(400);
  });

  it("tickets are always created in the caller's own organisation", async () => {
    const { id } = await createTicket(agentB);
    const stored = await Ticket.findById(id).lean();
    expect(stored?.orgId.toString()).toBe(seeded["org-b"]!.orgId);
  });
});

describe("roles", () => {
  it("an Agent cannot delete tickets (403)", async () => {
    const { id } = await createTicket(agentA);
    expect((await agentA.delete(`/api/tickets/${id}`)).status).toBe(403);
    expect(await Ticket.exists({ _id: id })).toBeTruthy();
  });

  it("an Admin can delete their own organisation's tickets", async () => {
    const { id } = await createTicket(agentA);
    expect((await adminA.delete(`/api/tickets/${id}`)).status).toBe(204);
    expect(await Ticket.exists({ _id: id })).toBeFalsy();
  });

  it("an Agent cannot see the admin summary (403)", async () => {
    expect((await agentA.get("/api/admin/summary")).status).toBe(403);
  });
});

describe("ticket lifecycle", () => {
  it("creates an open ticket with an SLA deadline and a history entry", async () => {
    const before = Date.now();
    const ticket = (await createTicket(agentA, { priority: "high" })) as any;
    expect(ticket.status).toBe("open");
    expect(ticket.createdBy.name).toBe("Arjun Agent");
    expect(ticket.statusHistory).toEqual([
      expect.objectContaining({ from: null, to: "open", changedBy: expect.any(Object) }),
    ]);
    const due = new Date(ticket.sla.responseDueAt).getTime();
    expect(due - before).toBeGreaterThanOrEqual(8 * 3600_000 - 1000);
    expect(due - before).toBeLessThanOrEqual(8 * 3600_000 + 5000);
    expect(ticket.sla.breached).toBe(false);
  });

  it("moves Open → In Progress → Resolved → Closed and records each change", async () => {
    const { id } = await createTicket(agentA);
    for (const status of ["in_progress", "resolved", "closed"]) {
      const res = await agentA.patch(`/api/tickets/${id}/status`).send({ status });
      expect(res.status).toBe(200);
      expect(res.body.ticket.status).toBe(status);
    }
    const res = await agentA.get(`/api/tickets/${id}`);
    expect(res.body.ticket.statusHistory.map((h: { to: string }) => h.to)).toEqual([
      "open",
      "in_progress",
      "resolved",
      "closed",
    ]);
    expect(res.body.ticket.sla.firstRespondedAt).not.toBeNull();
    expect(res.body.ticket.resolvedAt).not.toBeNull();
    expect(res.body.ticket.allowedTransitions).toEqual([]);
  });

  it("rejects moves that skip the rules, and leaves the ticket unchanged", async () => {
    const { id } = await createTicket(agentA);
    await agentA.patch(`/api/tickets/${id}/status`).send({ status: "closed" });
    const res = await agentA.patch(`/api/tickets/${id}/status`).send({ status: "open" });
    expect(res.status).toBe(409);
    expect((await Ticket.findById(id).lean())?.status).toBe("closed");
  });

  it("rejects an unknown status and an invalid ticket id", async () => {
    const { id } = await createTicket(agentA);
    expect((await agentA.patch(`/api/tickets/${id}/status`).send({ status: "done" })).status).toBe(400);
    expect((await agentA.get("/api/tickets/not-an-id")).status).toBe(404);
  });

  it("validates new tickets", async () => {
    const res = await agentA.post("/api/tickets").send({ subject: "x", priority: "urgent" });
    expect(res.status).toBe(400);
  });
});

describe("SLA breaches through the API", () => {
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000);

  beforeEach(async () => {
    await Ticket.deleteMany({});
  });

  it("flags tickets past their deadline and counts them in the summary", async () => {
    // Critical ticket created 3h ago with no response: breached.
    const late = await createTicket(agentA, { subject: "Overdue", priority: "critical" });
    await Ticket.updateOne({ _id: late.id }, { responseDueAt: hoursAgo(1) });
    // Low ticket just created: not breached.
    const fresh = await createTicket(agentA, { subject: "Fresh", priority: "low" });
    // Answered in time, then resolved: not breached.
    const ok = await createTicket(agentA, { subject: "Handled", priority: "medium" });
    await agentA.patch(`/api/tickets/${ok.id}/status`).send({ status: "resolved" });
    // Answered after the deadline, then resolved: stays breached.
    const lateReply = await createTicket(agentA, { subject: "Late reply", priority: "high" });
    await Ticket.updateOne({ _id: lateReply.id }, { responseDueAt: hoursAgo(1) });
    await agentA.patch(`/api/tickets/${lateReply.id}/status`).send({ status: "resolved" });
    // A breached ticket in Org B must not appear in Org A's numbers.
    const other = await createTicket(agentB, { subject: "Org B overdue" });
    await Ticket.updateOne({ _id: other.id }, { responseDueAt: hoursAgo(1) });

    const breached = await agentA.get("/api/tickets?breached=true");
    expect(breached.body.tickets.map((t: { id: string }) => t.id).sort()).toEqual(
      [late.id, lateReply.id].sort(),
    );

    const notBreached = await agentA.get("/api/tickets?breached=false");
    expect(notBreached.body.tickets.map((t: { id: string }) => t.id).sort()).toEqual(
      [fresh.id, ok.id].sort(),
    );

    const summary = await adminA.get("/api/admin/summary");
    expect(summary.status).toBe(200);
    expect(summary.body.organization.name).toBe("Organisation A");
    expect(summary.body.counts).toEqual({
      total: 4,
      open: 2,
      breached: 2,
      breachedActive: 1,
      resolved: 2,
    });
    expect(summary.body.byPriority).toContainEqual({
      priority: "critical",
      open: 1,
      breached: 1,
      resolved: 0,
    });

    const summaryB = await adminB.get("/api/admin/summary");
    expect(summaryB.body.counts).toMatchObject({ total: 1, breached: 1 });
  });
});
