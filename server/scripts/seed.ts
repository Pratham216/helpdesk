import "dotenv/config";
import { connectDb, disconnectDb } from "../src/db/connect.js";
import { seedDemoTickets } from "../src/db/demo-tickets.js";
import { DEFAULT_SEED_PASSWORD, SEED_ORGS, seedOrgsAndUsers } from "../src/db/seed.js";

// Needs only MONGODB_URI, so it can seed a hosted database from a laptop:
//   MONGODB_URI="mongodb+srv://..." pnpm seed
const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is not set");
  process.exit(1);
}
const password = process.env.SEED_PASSWORD || DEFAULT_SEED_PASSWORD;

// Show where we are writing, without credentials.
const target = new URL(uri);
console.log(`Seeding ${target.host}${target.pathname || ""} …`);

await connectDb(uri);
try {
  const orgs = await seedOrgsAndUsers(password);
  const ticketCount = await seedDemoTickets(orgs);
  console.log("Organisations and users:");
  for (const org of SEED_ORGS) {
    for (const user of org.users) {
      console.log(`  ${org.name.padEnd(15)} ${user.role.padEnd(6)} ${user.email}`);
    }
  }
  console.log(`Password for all accounts: ${password}`);
  console.log(`Demo tickets replaced: ${ticketCount} created`);
} finally {
  await disconnectDb();
}
