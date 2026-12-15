import { describe, expect, it } from "vitest";
import { seedDemoTickets } from "../src/db/demo-tickets.js";
import { seedOrgsAndUsers } from "../src/db/seed.js";
import { isBreached } from "../src/domain/sla.js";
import { Ticket } from "../src/models/Ticket.js";

describe("demo seed", () => {
  it("creates a mix of breached and on-time tickets in each organisation, and is repeatable", async () => {
    const orgs = await seedOrgsAndUsers();
    const now = new Date();
    await seedDemoTickets(orgs, now);
    const count = await seedDemoTickets(orgs, now); // second run replaces, not duplicates
    expect(await Ticket.countDocuments()).toBe(count);

    for (const slug of ["org-a", "org-b"]) {
      const tickets = await Ticket.find({ orgId: orgs[slug]!.orgId }).lean();
      const breached = tickets.filter((t) => isBreached(t, now));
      expect(breached.length).toBeGreaterThan(0);
      expect(breached.length).toBeLessThan(tickets.length);
      // Backdated creation times are kept.
      expect(tickets.some((t) => now.getTime() - t.createdAt.getTime() > 24 * 3600_000)).toBe(true);
    }
  });
});
