import type { RequestHandler } from "express";
import { isValidObjectId } from "mongoose";
import { SESSION_COOKIE, verifySession } from "../auth/session.js";
import { type Role, User } from "../models/User.js";
import "../types/express.js";
import { HttpError } from "./errors.js";

/**
 * Rejects the request with 401 unless it carries a valid session cookie for a
 * user that still exists. The user's orgId and role always come from the
 * database, never from the request, so they cannot be spoofed.
 */
export function requireAuth(jwtSecret: string): RequestHandler {
  return async (req, _res, next) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    const userId = typeof token === "string" ? verifySession(token, jwtSecret) : null;
    if (!userId || !isValidObjectId(userId)) {
      return next(new HttpError(401, "Authentication required"));
    }

    const user = await User.findById(userId).lean();
    if (!user) {
      return next(new HttpError(401, "Authentication required"));
    }

    req.user = {
      id: user._id.toString(),
      orgId: user.orgId.toString(),
      role: user.role,
      name: user.name,
      email: user.email,
    };
    next();
  };
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(new HttpError(401, "Authentication required"));
    if (!roles.includes(req.user.role)) {
      return next(new HttpError(403, "You do not have permission to do this"));
    }
    next();
  };
}
