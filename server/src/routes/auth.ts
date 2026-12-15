import bcrypt from "bcryptjs";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "../auth/session.js";
import { HttpError } from "../middleware/errors.js";
import { requireAuth } from "../middleware/auth.js";
import { Organization } from "../models/Organization.js";
import { User } from "../models/User.js";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});

// Compared against when the email is unknown, so both paths take similar time.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

export interface AuthRouterOptions {
  jwtSecret: string;
  secureCookies: boolean;
  /** Whether AI triage suggestions are available, reported to the client. */
  aiTriage?: boolean;
}

export function createAuthRouter({ jwtSecret, secureCookies, aiTriage = false }: AuthRouterOptions) {
  const router = Router();

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many login attempts, try again later" },
  });

  router.post("/login", loginLimiter, async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);

    const user = await User.findOne({ email }).select("+passwordHash").lean();
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      throw new HttpError(401, "Invalid email or password");
    }

    res.cookie(SESSION_COOKIE, signSession(user._id.toString(), jwtSecret), {
      ...sessionCookieOptions(secureCookies),
    });
    res.json({
      user: { id: user._id.toString(), name: user.name, email: user.email, role: user.role },
    });
  });

  router.post("/logout", (_req, res) => {
    const { maxAge: _maxAge, ...options } = sessionCookieOptions(secureCookies);
    res.clearCookie(SESSION_COOKIE, options);
    res.status(204).end();
  });

  router.get("/me", requireAuth(jwtSecret), async (req, res) => {
    const user = req.user!;
    const org = await Organization.findById(user.orgId).lean();
    res.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      organization: org ? { id: org._id.toString(), name: org.name } : null,
      features: { aiTriage },
    });
  });

  return router;
}
