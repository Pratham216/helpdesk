import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { createAdminRouter } from "./routes/admin.js";
import { createAuthRouter } from "./routes/auth.js";
import { healthRouter } from "./routes/health.js";
import { createTicketsRouter } from "./routes/tickets.js";

export interface AppOptions {
  corsOrigin: string;
  jwtSecret: string;
  /** Send cookies only over HTTPS. True in production. */
  secureCookies: boolean;
}

export function createApp({ corsOrigin, jwtSecret, secureCookies }: AppOptions) {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors({ origin: corsOrigin.split(","), credentials: true }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  // Public routes: health check, login and logout only.
  app.use("/api/health", healthRouter);
  app.use("/api/auth", createAuthRouter({ jwtSecret, secureCookies }));

  // Everything else under /api requires a signed-in user.
  app.use("/api", requireAuth(jwtSecret));
  app.use("/api/tickets", createTicketsRouter());
  app.use("/api/admin", createAdminRouter());

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
