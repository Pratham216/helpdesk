import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { TEST_JWT_SECRET } from "./helpers.js";

const clientDir = mkdtempSync(path.join(tmpdir(), "helpdesk-client-"));
mkdirSync(path.join(clientDir, "assets"));
writeFileSync(path.join(clientDir, "index.html"), "<!doctype html><div id=root></div>");
writeFileSync(path.join(clientDir, "assets", "app-abc123.js"), "console.log(1)");

const app = createApp({ jwtSecret: TEST_JWT_SECRET, secureCookies: true, clientDir });

describe("serving the built client", () => {
  it("serves index.html for the app's pages so client routes work on reload", async () => {
    for (const url of ["/", "/tickets", "/tickets/123", "/admin"]) {
      const res = await request(app).get(url);
      expect(res.status).toBe(200);
      expect(res.text).toContain('<div id=root>');
    }
  });

  it("serves hashed assets with long caching and 404s missing ones", async () => {
    const ok = await request(app).get("/assets/app-abc123.js");
    expect(ok.status).toBe(200);
    expect(ok.headers["cache-control"]).toContain("immutable");
    expect((await request(app).get("/assets/missing.js")).status).toBe(404);
  });

  it("never serves the client for API paths: they still require a login", async () => {
    expect((await request(app).get("/api/tickets")).status).toBe(401);
    expect((await request(app).get("/api/anything-else")).status).toBe(401);
  });
});
