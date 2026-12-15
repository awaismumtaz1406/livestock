import { createHash } from "node:crypto";
import { env } from "../config/env.js";
import User from "../models/User.js";
import { reject } from "./authGuard.js";

export const cookie = env.production ? "__Host-airtel" : "airtel_session";
export const digest = value => createHash("sha256").update(value).digest("hex");

export function sessionToken(req) {
  const value = req.cookies[cookie];
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value) ? value : null;
}

export async function requireUser(req, res, next) {
  res.set("Cache-Control", "no-store");
  const token = sessionToken(req);
  const user = token && await User.findOne({
    sessionHash: digest(token), sessionExpires: { $gt: new Date() }, emailVerifiedAt: { $ne: null },
  });
  if (!user) return reject(res, "SESSION_REQUIRED");
  req.user = user;
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user.role !== "admin") return res.status(403).json({ message: "Admin access required." });
  next();
}
