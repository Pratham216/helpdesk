import bcrypt from "bcryptjs";
import { Organization } from "../models/Organization.js";
import { type Role, User } from "../models/User.js";

// Synthetic demo data only. Safe to publish: these accounts exist solely for review.
export const DEFAULT_SEED_PASSWORD = "Helpdesk@2026";

interface SeedUser {
  name: string;
  email: string;
  role: Role;
}

interface SeedOrg {
  name: string;
  slug: string;
  users: SeedUser[];
}

export const SEED_ORGS: SeedOrg[] = [
  {
    name: "Organisation A",
    slug: "org-a",
    users: [
      { name: "Asha Admin", email: "admin.a@helpdesk.test", role: "admin" },
      { name: "Arjun Agent", email: "agent.a@helpdesk.test", role: "agent" },
    ],
  },
  {
    name: "Organisation B",
    slug: "org-b",
    users: [
      { name: "Bela Admin", email: "admin.b@helpdesk.test", role: "admin" },
      { name: "Bharat Agent", email: "agent.b@helpdesk.test", role: "agent" },
    ],
  },
];

/**
 * Creates or updates the demo organisations and users. Idempotent: running it
 * again resets the demo users' names, roles and password.
 */
export async function seedOrgsAndUsers(password = DEFAULT_SEED_PASSWORD) {
  const passwordHash = await bcrypt.hash(password, 10);
  const result: Record<string, { orgId: string; users: Record<string, string> }> = {};

  for (const org of SEED_ORGS) {
    const orgDoc = await Organization.findOneAndUpdate(
      { slug: org.slug },
      { name: org.name, slug: org.slug },
      { upsert: true, returnDocument: "after" },
    );
    const users: Record<string, string> = {};
    for (const user of org.users) {
      const userDoc = await User.findOneAndUpdate(
        { email: user.email },
        { ...user, orgId: orgDoc._id, passwordHash },
        { upsert: true, returnDocument: "after" },
      );
      users[user.email] = userDoc._id.toString();
    }
    result[org.slug] = { orgId: orgDoc._id.toString(), users };
  }

  return result;
}
