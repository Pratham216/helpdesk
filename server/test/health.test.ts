import request from "supertest";
import { describe, expect, it } from "vitest";
import { makeTestApp } from "./helpers.js";

const app = makeTestApp();

describe("health", () => {
  it("GET /api/health is public and returns ok", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });
});

describe("error handling", () => {
  it("returns 400, not 500, for a malformed JSON body", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{not json");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid request" });
  });
});
