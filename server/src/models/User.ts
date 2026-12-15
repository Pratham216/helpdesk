import { type InferSchemaType, model, Schema } from "mongoose";

export const ROLES = ["admin", "agent"] as const;
export type Role = (typeof ROLES)[number];

const userSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    name: { type: String, required: true, trim: true },
    // Emails are unique across the whole system so login needs only email + password.
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    role: { type: String, enum: ROLES, required: true },
    // Never returned by default; queries must opt in with .select("+passwordHash").
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof userSchema>;
export const User = model("User", userSchema);
