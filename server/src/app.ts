import { existsSync } from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import type { Suggester } from "./ai/triage.js";
import { createAdminRouter } from "./routes/admin.js";
import { createAuthRouter } from "./routes/auth.js";
import { healthRouter } from "./routes/health.js";
import { createTicketsRouter } from "./routes/tickets.js";

export interface AppOptions {
  /** Comma-separated origins allowed to call the API cross-site. Not needed when the client is served by this app. */
  corsOrigin?: string;
  jwtSecret: string;
  /** Send cookies only over HTTPS. True in production. */
  secureCookies: boolean;
  /** Folder with the built client. When set, the app serves it, so client and API share one origin. */
  clientDir?: string;
  /** AI triage suggester. When absent, the feature is reported as off. */
  suggester?: Suggester;
}

export function createApp({ corsOrigin, jwtSecret, secureCookies, clientDir, suggester }: AppOptions) {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  if (corsOrigin) {
    app.use(cors({ origin: corsOrigin.split(",").map((o) => o.trim()), credentials: true }));
  }
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  // Public routes: health check, login and logout only.
  app.use("/api/health", healthRouter);
  app.use("/api/auth", createAuthRouter({ jwtSecret, secureCookies, aiTriage: Boolean(suggester) }));

  // Everything else under /api requires a signed-in user.
  app.use("/api", requireAuth(jwtSecret));
  app.use("/api/tickets", createTicketsRouter({ suggester }));
  app.use("/api/admin", createAdminRouter());

  if (clientDir) serveClient(app, clientDir);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

/** Serves the built single-page client, sending index.html for any non-API GET. */
function serveClient(app: express.Express, clientDir: string) {
  const indexFile = path.join(clientDir, "index.html");
  if (!existsSync(indexFile)) {
    throw new Error(`Client build not found at ${indexFile}. Run "pnpm build" first.`);
  }
  // Vite puts hashed files in /assets, so they can be cached for a long time.
  app.use(
    "/assets",
    express.static(path.join(clientDir, "assets"), { immutable: true, maxAge: "1y", fallthrough: false }),
  );
  app.use(express.static(clientDir, { index: false }));
  app.use((req, res, next) => {
    if ((req.method !== "GET" && req.method !== "HEAD") || req.path.startsWith("/api")) return next();
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(indexFile);
  });
}
