import { Router } from "express";
import { Types } from "mongoose";
import { requireRole } from "../middleware/auth.js";
import { Organization } from "../models/Organization.js";
import { PRIORITIES, Ticket } from "../models/Ticket.js";

/** Aggregation expression: true when the ticket's SLA is breached at `now`. */
function breachedExpr(now: Date) {
  const responded = { $ifNull: ["$firstRespondedAt", null] };
  return {
    $or: [
      { $and: [{ $eq: [responded, null] }, { $lt: ["$responseDueAt", now] }] },
      { $and: [{ $ne: [responded, null] }, { $gt: [responded, "$responseDueAt"] }] },
    ],
  };
}

const countIf = (condition: unknown) => ({ $sum: { $cond: [condition, 1, 0] } });
const isActive = { $in: ["$status", ["open", "in_progress"]] };

export function createAdminRouter() {
  const router = Router();
  router.use(requireRole("admin"));

  /** SLA summary for the Admin's own organisation only. */
  router.get("/summary", async (req, res) => {
    const orgId = new Types.ObjectId(req.user!.orgId);
    const now = new Date();
    const breached = breachedExpr(now);

    const [totals = {}] = await Ticket.aggregate([
      { $match: { orgId } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          open: countIf(isActive),
          resolved: countIf({ $in: ["$status", ["resolved", "closed"]] }),
          breached: countIf(breached),
          breachedActive: countIf({ $and: [breached, isActive] }),
        },
      },
    ]);

    const byPriorityRows = await Ticket.aggregate<{
      _id: string;
      open: number;
      breached: number;
      resolved: number;
    }>([
      { $match: { orgId } },
      {
        $group: {
          _id: "$priority",
          open: countIf(isActive),
          breached: countIf(breached),
          resolved: countIf({ $in: ["$status", ["resolved", "closed"]] }),
        },
      },
    ]);

    const org = await Organization.findById(orgId).lean();
    res.json({
      organization: org ? { id: org._id.toString(), name: org.name } : null,
      generatedAt: now.toISOString(),
      counts: {
        total: totals.total ?? 0,
        open: totals.open ?? 0,
        breached: totals.breached ?? 0,
        breachedActive: totals.breachedActive ?? 0,
        resolved: totals.resolved ?? 0,
      },
      byPriority: PRIORITIES.map((priority) => {
        const row = byPriorityRows.find((r) => r._id === priority);
        return {
          priority,
          open: row?.open ?? 0,
          breached: row?.breached ?? 0,
          resolved: row?.resolved ?? 0,
        };
      }),
    });
  });

  return router;
}
