import { Types } from "mongoose";
import { responseDueAt } from "../domain/sla.js";
import { type Category, type Priority, type Status, Ticket } from "../models/Ticket.js";

// Synthetic demo tickets. Ages are relative to when the seed runs, so a fresh
// seed always shows a mix of on-time, at-risk and breached tickets.
interface DemoTicket {
  subject: string;
  description: string;
  priority: Priority;
  category: Category;
  /** Hours before seeding that the ticket was created. */
  ageHours: number;
  /** Status changes, each at `afterHours` after creation. */
  changes: { to: Status; afterHours: number }[];
}

const DEMO: Record<string, DemoTicket[]> = {
  "org-a": [
    { subject: "Payment terminal at till 3 offline", description: "Card reader shows 'No host'. Customers can only pay cash.", priority: "critical", category: "hardware", ageHours: 5, changes: [] },
    { subject: "Cannot access shared sales drive", description: "Permission denied on S:\\Sales since this morning.", priority: "high", category: "access", ageHours: 3, changes: [{ to: "in_progress", afterHours: 1 }] },
    { subject: "Email signature template request", description: "Need the new branding in the email signature.", priority: "low", category: "software", ageHours: 10, changes: [] },
    { subject: "Wi-Fi drops in meeting room 2", description: "Connection drops every few minutes during calls.", priority: "medium", category: "network", ageHours: 30, changes: [{ to: "in_progress", afterHours: 26 }] },
    { subject: "Duplicate invoice in billing export", description: "Invoice INV-1042 appears twice in the monthly export.", priority: "high", category: "billing", ageHours: 48, changes: [{ to: "in_progress", afterHours: 2 }, { to: "resolved", afterHours: 20 }] },
    { subject: "New starter laptop setup", description: "Laptop for a new team member starting Monday.", priority: "medium", category: "hardware", ageHours: 96, changes: [{ to: "in_progress", afterHours: 4 }, { to: "resolved", afterHours: 30 }, { to: "closed", afterHours: 50 }] },
  ],
  "org-b": [
    { subject: "Warehouse scanner app crashes on login", description: "Handheld scanners crash right after sign-in.", priority: "critical", category: "software", ageHours: 1, changes: [] },
    { subject: "VPN slow for remote dispatch team", description: "VPN throughput under 1 Mbps since yesterday.", priority: "high", category: "network", ageHours: 12, changes: [] },
    { subject: "Reset password for route planner tool", description: "Locked out after too many attempts.", priority: "medium", category: "access", ageHours: 6, changes: [{ to: "resolved", afterHours: 1 }] },
    { subject: "Printer jam at loading bay", description: "Label printer jams on every third label.", priority: "low", category: "hardware", ageHours: 100, changes: [{ to: "in_progress", afterHours: 80 }] },
    { subject: "Fuel card charges not matching", description: "Two fuel card charges are missing from the statement.", priority: "medium", category: "billing", ageHours: 72, changes: [{ to: "in_progress", afterHours: 5 }, { to: "resolved", afterHours: 40 }, { to: "closed", afterHours: 60 }] },
  ],
};

export interface SeededOrg {
  orgId: string;
  users: Record<string, string>;
}

/** Replaces all tickets in the demo organisations with the demo set. */
export async function seedDemoTickets(orgs: Record<string, SeededOrg>, now = new Date()) {
  let count = 0;
  for (const [slug, tickets] of Object.entries(DEMO)) {
    const org = orgs[slug];
    if (!org) continue;
    const userIds = Object.values(org.users);
    const orgId = new Types.ObjectId(org.orgId);
    await Ticket.deleteMany({ orgId });

    const docs = tickets.map((demo, index) => {
      const createdAt = new Date(now.getTime() - demo.ageHours * 3600_000);
      const at = (h: number) => new Date(createdAt.getTime() + h * 3600_000);
      // Alternate creators/handlers between the org's users.
      const creator = userIds[index % userIds.length]!;
      const handler = userIds[(index + 1) % userIds.length]!;

      const history: { from: Status | null; to: Status; changedBy: string; changedAt: Date }[] = [
        { from: null, to: "open", changedBy: creator, changedAt: createdAt },
      ];
      let status: Status = "open";
      let resolvedAt: Date | null = null;
      for (const change of demo.changes) {
        history.push({ from: status, to: change.to, changedBy: handler, changedAt: at(change.afterHours) });
        status = change.to;
        if (status === "resolved") resolvedAt = at(change.afterHours);
      }
      const firstChange = demo.changes[0];

      return {
        orgId,
        subject: demo.subject,
        description: demo.description,
        priority: demo.priority,
        category: demo.category,
        status,
        createdBy: creator,
        responseDueAt: responseDueAt(createdAt, demo.priority),
        firstRespondedAt: firstChange ? at(firstChange.afterHours) : null,
        resolvedAt,
        statusHistory: history,
        createdAt,
        updatedAt: history.at(-1)!.changedAt,
      };
    });

    // timestamps: false keeps the backdated createdAt/updatedAt above.
    await Ticket.insertMany(docs, { timestamps: false });
    count += docs.length;
  }
  return count;
}
