import { createApp } from "../src/app.js";

export const TEST_JWT_SECRET = "test-secret-that-is-at-least-32-characters-long";

export function makeTestApp() {
  return createApp({
    corsOrigin: "http://localhost:5173",
    jwtSecret: TEST_JWT_SECRET,
    secureCookies: false,
  });
}
