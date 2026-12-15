import request from "supertest";
import { createApp } from "../src/app.js";
import { DEFAULT_SEED_PASSWORD } from "../src/db/seed.js";

export const TEST_JWT_SECRET = "test-secret-that-is-at-least-32-characters-long";

export function makeTestApp() {
  return createApp({
    corsOrigin: "http://localhost:5173",
    jwtSecret: TEST_JWT_SECRET,
    secureCookies: false,
  });
}

/** Returns a supertest agent that is signed in as `email` (cookies persist). */
export async function signedInAs(app: ReturnType<typeof makeTestApp>, email: string) {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send({ email, password: DEFAULT_SEED_PASSWORD });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status}`);
  return agent;
}
