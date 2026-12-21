import { createHash } from "node:crypto";
import { env } from "../config/env.js";
import { adminKeyId } from "../services/adminMfa.js";
import User from "../models/User.js";
import { reject } from "./authGuard.js";

export const cookie = env.production ? "__Host-airtel" : "airtel_session";
export const digest = value => createHash("sha256").update(value).digest("hex");

export const adminCookie = cookie + "_admin";

export function sessionToken(req, name = cookie) {
  const value = req.cookies[name];
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value) ? value : null;
}

async function currentUser(req, admin = false) {
  const token = sessionToken(req, admin ? adminCookie : cookie);
  if (!token) return null;
  const query = User.findOne({
    sessionHash: digest(token), sessionExpires: { $gt: new Date() },
    emailVerifiedAt: { $ne: null }, temporaryPasswordExpires: null,
    role: admin ? "admin" : { $in: ["buyer", "seller"] },
  });
  if (!admin) return query;
  const user = await query.select("+adminKeyId");
  return user?.adminKeyId && user.adminKeyId === adminKeyId(user.email) ? user : null;
}

export async function optionalUser(req, res, next) {
  res.set("Cache-Control", "no-store");
  req.user = await currentUser(req);
  next();
}

export async function requireUser(req, res, next) {
  res.set("Cache-Control", "no-store");
  req.user = await currentUser(req);
  if (!req.user) return reject(res, "SESSION_REQUIRED");
  next();
}

export async function requireAdmin(req, res, next) {
  res.set("Cache-Control", "no-store");
  req.user = await currentUser(req, true);
  if (!req.user) {
    if (sessionToken(req)) return res.status(403).json({ message: "Admin access required." });
    return reject(res, "SESSION_REQUIRED");
  }
  next();
}
