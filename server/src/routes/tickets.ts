import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { isValidObjectId, Types } from "mongoose";
import { z } from "zod";
import type { Suggester } from "../ai/triage.js";
import { responseDueAt, slaState } from "../domain/sla.js";
import { canTransition, TRANSITIONS } from "../domain/status.js";
import { requireRole } from "../middleware/auth.js";
import { HttpError } from "../middleware/errors.js";
import { CATEGORIES, PRIORITIES, type Status, STATUSES, Ticket } from "../models/Ticket.js";

const createSchema = z
  .object({
    subject: z.string().trim().min(3).max(200),
    description: z.string().trim().min(1).max(5000),
    priority: z.enum(PRIORITIES),
    category: z.enum(CATEGORIES),
    // Optional record of what the AI suggested, so it can be compared with the agent's choice.
    aiSuggestion: z
      .object({ category: z.enum(CATEGORIES), priority: z.enum(PRIORITIES) })
      .strict()
      .nullable()
      .optional(),
  })
  .strict(); // rejects unknown fields such as orgId or status

const suggestSchema = z
  .object({
    subject: z.string().trim().min(3).max(200),
    description: z.string().trim().max(5000).default(""),
  })
  .strict();

const statusSchema = z.object({ status: z.enum(STATUSES) }).strict();

const listQuerySchema = z.object({
  status: z.enum(STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  category: z.enum(CATEGORIES).optional(),
  breached: z.enum(["true", "false"]).optional(),
  q: z.string().trim().max(100).optional(),
});

type PopulatedUser = { _id: Types.ObjectId; name: string } | null;

interface TicketLean {
  _id: Types.ObjectId;
  subject: string;
  description: string;
  priority: (typeof PRIORITIES)[number];
  category: (typeof CATEGORIES)[number];
  status: Status;
  createdBy: PopulatedUser | Types.ObjectId;
  responseDueAt: Date;
  firstRespondedAt?: Date | null;
  resolvedAt?: Date | null;
  aiSuggestion?: { category: (typeof CATEGORIES)[number]; priority: (typeof PRIORITIES)[number] } | null;
  createdAt: Date;
  updatedAt: Date;
  statusHistory: {
    from?: Status | null;
    to: Status;
    changedBy: PopulatedUser | Types.ObjectId;
    changedAt: Date;
  }[];
}

function userRef(value: PopulatedUser | Types.ObjectId) {
  if (value && "name" in value) return { id: value._id.toString(), name: value.name };
  return value ? { id: value.toString(), name: "Unknown" } : null;
}

function serialize(ticket: TicketLean, now = new Date()) {
  return {
    id: ticket._id.toString(),
    subject: ticket.subject,
    description: ticket.description,
    priority: ticket.priority,
    category: ticket.category,
    status: ticket.status,
    createdBy: userRef(ticket.createdBy),
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
    resolvedAt: ticket.resolvedAt?.toISOString() ?? null,
    sla: slaState(ticket, now),
    aiSuggestion: ticket.aiSuggestion
      ? { category: ticket.aiSuggestion.category, priority: ticket.aiSuggestion.priority }
      : null,
    allowedTransitions: TRANSITIONS[ticket.status],
    statusHistory: ticket.statusHistory.map((entry) => ({
      from: entry.from ?? null,
      to: entry.to,
      changedBy: userRef(entry.changedBy),
      changedAt: entry.changedAt.toISOString(),
    })),
  };
}

/** Mongo filter matching tickets whose SLA is breached at `now`. */
export function breachedFilter(now: Date) {
  return {
    $or: [
      { firstRespondedAt: null, responseDueAt: { $lt: now } },
      { $expr: { $gt: ["$firstRespondedAt", "$responseDueAt"] } },
    ],
  };
}

function escapeRegex(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The only way routes look up a single ticket: by id AND the caller's orgId.
 * A ticket from another organisation is indistinguishable from a missing one (404).
 */
function scopedId(id: string, orgId: string) {
  if (!isValidObjectId(id)) throw new HttpError(404, "Ticket not found");
  return { _id: new Types.ObjectId(id), orgId: new Types.ObjectId(orgId) };
}

const POPULATE = [
  { path: "createdBy", select: "name" },
  { path: "statusHistory.changedBy", select: "name" },
];

export interface TicketsRouterOptions {
  suggester?: Suggester;
}

export function createTicketsRouter({ suggester }: TicketsRouterOptions = {}) {
  const router = Router();

  // Each call costs an AI request, so limit it per signed-in user.
  const suggestLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    keyGenerator: (req) => req.user!.id,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many suggestion requests, try again in a minute" },
  });

  /** AI suggestion for category and priority. The agent decides whether to use it. */
  router.post("/suggest", suggestLimiter, async (req, res) => {
    if (!suggester) throw new HttpError(503, "AI suggestions are not configured");
    const input = suggestSchema.parse(req.body);
    const suggestion = await suggester(input);
    if (!suggestion) throw new HttpError(503, "AI suggestion is unavailable right now, choose manually");
    res.json({ suggestion });
  });

  router.get("/", async (req, res) => {
    const query = listQuerySchema.parse(req.query);
    const now = new Date();
    const filter: Record<string, unknown> = { orgId: new Types.ObjectId(req.user!.orgId) };
    if (query.status) filter.status = query.status;
    if (query.priority) filter.priority = query.priority;
    if (query.category) filter.category = query.category;
    if (query.q) filter.subject = { $regex: escapeRegex(query.q), $options: "i" };
    if (query.breached === "true") Object.assign(filter, breachedFilter(now));
    if (query.breached === "false") filter.$nor = [breachedFilter(now)];

    const tickets = await Ticket.find(filter)
      .sort({ createdAt: -1 })
      .limit(500)
      .populate(POPULATE)
      .lean<TicketLean[]>();
    res.json({ tickets: tickets.map((t) => serialize(t, now)) });
  });

  router.post("/", async (req, res) => {
    const input = createSchema.parse(req.body);
    const user = req.user!;
    const now = new Date();
    const ticket = await Ticket.create({
      ...input,
      orgId: user.orgId, // always the caller's organisation
      createdBy: user.id,
      status: "open",
      responseDueAt: responseDueAt(now, input.priority),
      statusHistory: [{ from: null, to: "open", changedBy: user.id, changedAt: now }],
    });
    const saved = await Ticket.findById(ticket._id).populate(POPULATE).lean<TicketLean>();
    res.status(201).json({ ticket: serialize(saved!) });
  });

  router.get("/:id", async (req, res) => {
    const ticket = await Ticket.findOne(scopedId(req.params.id, req.user!.orgId))
      .populate(POPULATE)
      .lean<TicketLean>();
    if (!ticket) throw new HttpError(404, "Ticket not found");
    res.json({ ticket: serialize(ticket) });
  });

  router.patch("/:id/status", async (req, res) => {
    const { status: to } = statusSchema.parse(req.body);
    const user = req.user!;
    const scope = scopedId(req.params.id, user.orgId);

    const current = await Ticket.findOne(scope).lean();
    if (!current) throw new HttpError(404, "Ticket not found");
    if (current.status === to) throw new HttpError(409, `Ticket is already ${to}`);
    if (!canTransition(current.status, to)) {
      throw new HttpError(409, `Cannot move a ticket from ${current.status} to ${to}`);
    }

    const now = new Date();
    const set: Record<string, unknown> = { status: to };
    if (!current.firstRespondedAt) set.firstRespondedAt = now;
    if (to === "resolved") set.resolvedAt = now;
    if (to === "open" || to === "in_progress") set.resolvedAt = null;

    // Matching on the old status makes this safe against two people changing it at once.
    const updated = await Ticket.findOneAndUpdate(
      { ...scope, status: current.status },
      {
        $set: set,
        $push: { statusHistory: { from: current.status, to, changedBy: user.id, changedAt: now } },
      },
      { returnDocument: "after" },
    )
      .populate(POPULATE)
      .lean<TicketLean>();
    if (!updated) throw new HttpError(409, "Ticket was changed by someone else, reload and retry");
    res.json({ ticket: serialize(updated, now) });
  });

  router.delete("/:id", requireRole("admin"), async (req, res) => {
    const result = await Ticket.deleteOne(scopedId(req.params.id, req.user!.orgId));
    if (result.deletedCount === 0) throw new HttpError(404, "Ticket not found");
    res.status(204).end();
  });

  return router;
}
