import { loadEnv } from "../src/config/env.js";
import { connectDb, disconnectDb } from "../src/db/connect.js";
import { seedDemoTickets } from "../src/db/demo-tickets.js";
import { DEFAULT_SEED_PASSWORD, SEED_ORGS, seedOrgsAndUsers } from "../src/db/seed.js";

const env = loadEnv();
const password = process.env.SEED_PASSWORD || DEFAULT_SEED_PASSWORD;

await connectDb(env.MONGODB_URI);
try {
  const orgs = await seedOrgsAndUsers(password);
  const ticketCount = await seedDemoTickets(orgs);
  console.log("Seeded organisations and users:");
  for (const org of SEED_ORGS) {
    for (const user of org.users) {
      console.log(`  ${org.name.padEnd(15)} ${user.role.padEnd(6)} ${user.email}`);
    }
  }
  console.log(`Password for all accounts: ${password}`);
  console.log(`Replaced demo tickets: ${ticketCount} created`);
} finally {
  await disconnectDb();
}
