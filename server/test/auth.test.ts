import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { SESSION_COOKIE, signSession } from "../src/auth/session.js";
import { DEFAULT_SEED_PASSWORD, seedOrgsAndUsers } from "../src/db/seed.js";
import { requireAuth, requireRole } from "../src/middleware/auth.js";
import { errorHandler } from "../src/middleware/errors.js";
import { makeTestApp, TEST_JWT_SECRET } from "./helpers.js";

const app = makeTestApp();
let seeded: Awaited<ReturnType<typeof seedOrgsAndUsers>>;

beforeAll(async () => {
  seeded = await seedOrgsAndUsers();
});

function login(email: string, password = DEFAULT_SEED_PASSWORD) {
  return request(app).post("/api/auth/login").send({ email, password });
}

function sessionCookie(res: request.Response): string {
  const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
  const cookie = raw?.find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  if (!cookie) throw new Error("no session cookie set");
  return cookie.split(";")[0]!;
}

describe("requests without a login are rejected", () => {
  it("GET /api/auth/me without a cookie returns 401", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
  });

  it("any other /api route without a cookie returns 401, not 404", async () => {
    const res = await request(app).get("/api/tickets");
    expect(res.status).toBe(401);
  });

  it("a token signed with the wrong secret is rejected", async () => {
    const userId = seeded["org-a"]!.users["agent.a@helpdesk.test"]!;
    const forged = jwt.sign({}, "some-other-secret-of-sufficient-length!!", { subject: userId });
    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", `${SESSION_COOKIE}=${forged}`);
    expect(res.status).toBe(401);
  });

  it("an expired token is rejected", async () => {
    const userId = seeded["org-a"]!.users["agent.a@helpdesk.test"]!;
    const expired = jwt.sign({ exp: Math.floor(Date.now() / 1000) - 60 }, TEST_JWT_SECRET, {
      subject: userId,
    });
    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", `${SESSION_COOKIE}=${expired}`);
    expect(res.status).toBe(401);
  });
});

describe("login", () => {
  it("accepts valid credentials and sets an httpOnly session cookie", async () => {
    const res = await login("admin.b@helpdesk.test");
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: "admin.b@helpdesk.test", role: "admin" });
    expect(res.body.user.passwordHash).toBeUndefined();

    const raw = (res.headers["set-cookie"] as unknown as string[]).join(";");
    expect(raw).toMatch(/HttpOnly/i);
    expect(raw).toMatch(/SameSite=Lax/i);
  });

  it("rejects a wrong password and an unknown email with the same message", async () => {
    const wrong = await login("agent.a@helpdesk.test", "wrong-password");
    const unknown = await login("nobody@helpdesk.test");
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it("rejects a malformed body with 400", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "not-an-email" });
    expect(res.status).toBe(400);
  });

  it("/me returns the user and their own organisation after login", async () => {
    const cookie = sessionCookie(await login("agent.a@helpdesk.test"));
    const res = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("agent.a@helpdesk.test");
    expect(res.body.organization).toEqual({
      id: seeded["org-a"]!.orgId,
      name: "Organisation A",
    });
  });

  it("logout clears the cookie", async () => {
    const res = await request(app).post("/api/auth/logout");
    expect(res.status).toBe(204);
    const raw = (res.headers["set-cookie"] as unknown as string[]).join(";");
    expect(raw).toMatch(new RegExp(`${SESSION_COOKIE}=;`));
  });
});

describe("requireRole", () => {
  // A small app just for this test; the real app has no test-only routes.
  const roleApp = express();
  roleApp.use((req, _res, next) => {
    req.cookies = Object.fromEntries(
      (req.headers.cookie ?? "").split("; ").map((c) => c.split("=") as [string, string]),
    );
    next();
  });
  roleApp.get("/admin-only", requireAuth(TEST_JWT_SECRET), requireRole("admin"), (_req, res) => {
    res.json({ ok: true });
  });
  roleApp.use(errorHandler);

  it("lets an Admin through", async () => {
    const token = signSession(seeded["org-a"]!.users["admin.a@helpdesk.test"]!, TEST_JWT_SECRET);
    const res = await request(roleApp)
      .get("/admin-only")
      .set("Cookie", `${SESSION_COOKIE}=${token}`);
    expect(res.status).toBe(200);
  });

  it("blocks an Agent with 403", async () => {
    const token = signSession(seeded["org-a"]!.users["agent.a@helpdesk.test"]!, TEST_JWT_SECRET);
    const res = await request(roleApp)
      .get("/admin-only")
      .set("Cookie", `${SESSION_COOKIE}=${token}`);
    expect(res.status).toBe(403);
  });
});
