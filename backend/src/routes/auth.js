import { Router } from "express";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { env } from "../config/env.js";
import User from "../models/User.js";
import { delivery, sendVerification } from "../services/mail.js";

const router = Router();
const minute = 60_000;
const lifetime = 7 * 24 * 60 * minute;
const cookie = env.production ? "__Host-airtel" : "airtel_session";
const options = { httpOnly: true, secure: env.production, sameSite: "lax", path: "/" };
const randomToken = () => randomBytes(32).toString("hex");
const digest = value => createHash("sha256").update(value).digest("hex");
const derive = promisify(scrypt);
const key = (password, salt) => derive(password, salt, 64, {
  N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024,
});
const limit = (count) => rateLimit({
  windowMs: 15 * minute, limit: count, standardHeaders: true, legacyHeaders: false,
  message: { message: "Too many attempts. Try again in 15 minutes." },
});

function emailOf(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)
    && !email.endsWith(".invalid") ? email : null;
}

function profile(user) {
  return { id: user.id, email: user.email, name: user.name, role: user.role, emailVerifiedAt: user.emailVerifiedAt };
}

router.use(cookieParser(), (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.headers.origin && req.headers.origin !== env.webOrigin) {
    return res.status(403).json({ message: "Unexpected request origin." });
  }
  if (req.method === "POST" && (!req.is("application/json") || !req.body)) {
    return res.status(400).json({ message: "Expected JSON." });
  }
  next();
});

router.post(["/signup", "/resend"], limit(10), async (req, res) => {
  const email = emailOf(req.body.email);
  if (!email) return res.status(400).json({ message: "Enter a valid email address." });
  const token = randomToken();
  const verificationHash = digest(token);
  const accepted = () => res.status(202).json({ delivery });
  try {
    // The unique email index also handles concurrent signups and cooldown conflicts.
    await User.findOneAndUpdate({
      email, emailVerifiedAt: null, passwordHash: null,
      $or: [{ verificationSentAt: null }, { verificationSentAt: { $lt: new Date(Date.now() - minute) } }],
    }, {
      $setOnInsert: { name: "Pending account" },
      $set: {
        verificationHash, verificationSentAt: new Date(),
        verificationExpires: new Date(Date.now() + 30 * minute),
      },
    }, { upsert: true });
  } catch (error) {
    if (error.code === 11000) return accepted();
    throw error;
  }
  try {
    await sendVerification(email, token);
  } catch (error) {
    console.error("Verification delivery failed", error.code || error.name);
    await User.updateOne({ email, verificationHash }, {
      $unset: { verificationHash: 1, verificationExpires: 1, verificationSentAt: 1 },
    });
    return res.status(503).json({ message: "Email delivery is unavailable. Please try again later." });
  }
  return accepted();
});

router.post("/verify-email", limit(15), async (req, res) => {
  const { token, name, password, role } = req.body;
  if (typeof name !== "string" || !name.trim() || name.length > 80 || !["buyer", "seller"].includes(role)) {
    return res.status(400).json({ message: "Enter your name and choose buyer or seller." });
  }
  if (typeof password !== "string" || password.length < 15 || password.length > 128) {
    return res.status(400).json({ message: "Use 15 to 128 characters for your password." });
  }
  const invalid = () => res.status(400).json({ message: "This link is invalid or expired. Request another link." });
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return invalid();
  const pending = () => ({
    verificationHash: digest(token), emailVerifiedAt: null,
    verificationExpires: { $gt: new Date() },
  });
  if (!(await User.exists(pending()))) return invalid();
  const salt = randomToken();
  const hash = await key(password, salt);
  const user = await User.findOneAndUpdate(pending(), {
    $set: { name: name.trim(), role, emailVerifiedAt: new Date(), passwordHash: salt + ":" + hash.toString("hex") },
    $unset: { verificationHash: 1, verificationExpires: 1, verificationSentAt: 1 },
  }, { returnDocument: "after" });
  if (!user) return invalid();
  res.json({ email: user.email });
});

router.post("/login", limit(15), async (req, res) => {
  const email = emailOf(req.body.email);
  const { password } = req.body;
  const invalid = () => res.status(401).json({ message: "Check your email and password, and verify your email before signing in." });
  if (!email || typeof password !== "string" || password.length > 128) return invalid();
  const user = await User.findOne({ email, emailVerifiedAt: { $ne: null } }).select("+passwordHash");
  const [salt, expected] = user?.passwordHash?.split(":") || [randomToken()];
  const actual = await key(password, salt);
  if (!expected || !timingSafeEqual(actual, Buffer.from(expected, "hex"))) return invalid();

  // A fresh login replaces the previous browser session for this account.
  const token = randomToken();
  await User.updateOne({ _id: user._id }, {
    sessionHash: digest(token), sessionExpires: new Date(Date.now() + lifetime),
  });
  res.cookie(cookie, token, { ...options, maxAge: lifetime }).json({ user: profile(user) });
});

router.get("/me", async (req, res) => {
  const token = req.cookies[cookie];
  const user = token && await User.findOne({
    sessionHash: digest(token), sessionExpires: { $gt: new Date() }, emailVerifiedAt: { $ne: null },
  });
  if (!user) return res.status(401).json({ message: "Please log in." });
  res.json({ user: profile(user) });
});

router.post("/logout", async (req, res) => {
  const token = req.cookies[cookie];
  if (token) await User.updateOne({ sessionHash: digest(token) }, {
    $unset: { sessionHash: 1, sessionExpires: 1 },
  });
  res.clearCookie(cookie, options).json({ success: true });
});

export default router;
