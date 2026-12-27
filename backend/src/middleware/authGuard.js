import { rateStore } from "./rateStore.js";
import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";

const errors = {
  INVALID_REQUEST: [400, "Check the form fields and try again."],
  INVALID_EMAIL: [400, "Enter a valid email address."],
  INVALID_PROFILE: [400, "Enter your name and choose buyer or seller."],
  INVALID_PASSWORD: [400, "Use 15 to 128 characters, including at least one non-space character."],
  INVALID_CODE: [400, "Invalid or expired code. Use the latest email or request another one."],
  INVALID_LINK: [400, "This link is invalid or expired. Request another link."],
  CHANGE_REQUIRED: [403, "Choose a new password to finish setting up your admin account."],
  INVALID_LOGIN: [401, "Check your email and password, and verify your email before signing in."],
  SESSION_REQUIRED: [401, "Please log in."],
  ORIGIN_BLOCKED: [403, "Open the account page on this site and try again."],
  BODY_TOO_LARGE: [413, "The form is too large. Check the field lengths."],
  JSON_REQUIRED: [415, "Submit this form as JSON."],
  RATE_LIMITED: [429, "Too many attempts. Wait before trying again."],
  DELIVERY_UNAVAILABLE: [503, "Email delivery is unavailable. Please try again later."],
  AUTH_UNAVAILABLE: [503, "Account services are temporarily unavailable. Try again later."],
};

export function reject(res, code, event) {
  const [status, message] = errors[code];
  // Only fixed identifiers belong in these logs. Never include bodies, URLs or cookies.
  if (event) console.warn(JSON.stringify({ scope: "auth", event, code, time: new Date().toISOString() }));
  return res.status(status).json({ code, message });
}

export function guard(req, res, next) {
  res.set("Cache-Control", "no-store");
  const mustMatch = env.production && req.method === "POST";
  if (((mustMatch || req.headers.origin !== undefined) && req.headers.origin !== env.webOrigin) ||
      req.headers["sec-fetch-site"] === "cross-site") {
    return reject(res, "ORIGIN_BLOCKED", "origin_rejected");
  }
  if (req.method === "POST" && !req.is("application/json")) return reject(res, "JSON_REQUIRED");
  next();
}

export function fields(...allowed) {
  return (req, res, next) => {
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        Object.keys(body).length !== allowed.length ||
        !allowed.every(key => Object.hasOwn(body, key) && typeof body[key] === "string")) {
      return reject(res, "INVALID_REQUEST", "unexpected_fields_or_types");
    }
    next();
  };
}

export function limit(count, options = {}, scope = "default") {
  const windowMs = 15 * 60_000;
  return rateLimit({
    windowMs, ...(env.production && { store: rateStore(scope, windowMs) }), limit: count, standardHeaders: true, legacyHeaders: false,
    handler: (_req, res) => reject(res, "RATE_LIMITED", "rate_limit"),
    ...options,
  });
}

export function authError(err, _req, res, next) {
  if (res.headersSent) return next(err);
  if (err.status === 413) return reject(res, "BODY_TOO_LARGE", "oversized_body");
  if (err.status === 415) return reject(res, "JSON_REQUIRED");
  if (err.status === 400) return reject(res, "INVALID_REQUEST", "malformed_body");
  return reject(res, "AUTH_UNAVAILABLE", "service_error");
}
