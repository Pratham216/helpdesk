import { type InferSchemaType, model, Schema } from "mongoose";

export const PRIORITIES = ["critical", "high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const STATUSES = ["open", "in_progress", "resolved", "closed"] as const;
export type Status = (typeof STATUSES)[number];

export const CATEGORIES = [
  "hardware",
  "software",
  "network",
  "access",
  "billing",
  "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

const statusChangeSchema = new Schema(
  {
    from: { type: String, enum: [...STATUSES, null], default: null },
    to: { type: String, enum: STATUSES, required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    changedAt: { type: Date, required: true, default: () => new Date() },
  },
  { _id: false },
);

const ticketSchema = new Schema(
  {
    // Every query for tickets must filter on orgId taken from the signed-in user.
    orgId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    priority: { type: String, enum: PRIORITIES, required: true },
    category: { type: String, enum: CATEGORIES, required: true },
    status: { type: String, enum: STATUSES, required: true, default: "open" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // Response deadline = createdAt + SLA hours for the priority.
    responseDueAt: { type: Date, required: true },
    // Set the first time the ticket leaves "open"; counts as the first response.
    firstRespondedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    statusHistory: { type: [statusChangeSchema], default: [] },
    // What the AI suggested when the ticket was created, kept to compare with
    // what the agent chose. Null when no suggestion was used.
    aiSuggestion: {
      type: new Schema(
        {
          category: { type: String, enum: CATEGORIES, required: true },
          priority: { type: String, enum: PRIORITIES, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
  },
  { timestamps: true },
);

ticketSchema.index({ orgId: 1, status: 1, createdAt: -1 });

export type TicketDoc = InferSchemaType<typeof ticketSchema>;
export const Ticket = model("Ticket", ticketSchema);
