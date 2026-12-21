import { Router, json } from "express";
import cookieParser from "cookie-parser";
import { guard, fields, reject, limit, authError } from "../middleware/authGuard.js";
import { verifyAdminCode } from "../services/adminMfa.js";
import { randomBytes, randomInt } from "node:crypto";
import { validPassword, hashPassword, matchesPassword } from "../services/passwords.js";
import { env } from "../config/env.js";
import User from "../models/User.js";
import { delivery, sendVerification, verificationMinutes, mailError } from "../services/mail.js";

import { adminCookie, cookie, digest, requireAdmin, requireUser, sessionToken } from "../middleware/session.js";
import workspace from "./workspace.js";

const router = Router();
const minute = 60_000;
const lifetime = 7 * 24 * 60 * minute;
const options = { httpOnly: true, secure: env.production, sameSite: "lax", path: "/" };
const randomToken = () => randomBytes(32).toString("hex");
function emailOf(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && !email.includes("..") && !email.startsWith(".") &&
    !email.includes(".@") && email.split("@")[0].length <= 64 && /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)
    && !email.endsWith(".invalid") ? email : null;
}

function profile(user) {
  return { id: user.id, email: user.email, name: user.name, role: user.role, sellerProfile: user.role === "seller" ? user.sellerProfile : undefined, emailVerifiedAt: user.emailVerifiedAt };
}

router.use(guard, json({ limit: "4kb", inflate: false }), cookieParser());

const clearVerification = {
  verificationHash: 1, verificationExpires: 1, verificationSentAt: 1,
  verificationCodeHash: 1, verificationAttempts: 1,
};

router.post(["/signup", "/resend"], limit(10, {}, "signup"), fields("email"), async (req, res) => {
  const email = emailOf(req.body.email);
  if (!email) return reject(res, "INVALID_EMAIL");
  const token = randomToken();
  const verificationHash = digest(token);
  const code = String(randomInt(1000000)).padStart(6, "0");
  const verificationCodeHash = await hashPassword(code);
  const accepted = () => res.status(202).json({ delivery });
  try {
    // The unique email index also handles concurrent signups and cooldown conflicts.
    await User.findOneAndUpdate({
      email, emailVerifiedAt: null, passwordHash: null,
      $or: [{ verificationSentAt: null }, { verificationSentAt: { $lt: new Date(Date.now() - minute) } }],
    }, {
      $setOnInsert: { name: "Pending account" },
      $set: {
        verificationHash, verificationCodeHash, verificationAttempts: 0, verificationSentAt: new Date(),
        verificationExpires: new Date(Date.now() + verificationMinutes * minute),
      },
    }, { upsert: true });
  } catch (error) {
    if (error.code === 11000) return accepted();
    throw error;
  }
  try {
    await sendVerification(email, token, code);
  } catch (error) {
    console.error("Verification delivery failed", mailError(error));
    await User.updateOne({ email, verificationHash }, {
      $unset: clearVerification,
    });
    return reject(res, "DELIVERY_UNAVAILABLE");
  }
  return accepted();
});

async function finishSignup(req, res) {
  const { token, name, password, role } = req.body;
  if (!name.trim() || /\p{Cc}/u.test(name) || name.length > 80 || !["buyer", "seller"].includes(role)) {
    return reject(res, "INVALID_PROFILE");
  }
  if (!validPassword(password)) {
    return reject(res, "INVALID_PASSWORD");
  }
  const byCode = Object.hasOwn(req.body, "code");
  const invalid = () => reject(res, byCode ? "INVALID_CODE" : "INVALID_LINK");
  const active = () => ({ emailVerifiedAt: null, verificationExpires: { $gt: new Date() } });
  let verificationHash;
  if (byCode) {
    const email = emailOf(req.body.email);
    if (!email || !/^\d{6}$/.test(req.body.code)) return invalid();
    // Reserve a guess atomically across clients. The link still works after five failures.
    const pending = await User.findOneAndUpdate({
      ...active(), email, verificationAttempts: { $lt: 5 },
    }, { $inc: { verificationAttempts: 1 } }).select("+verificationCodeHash +verificationHash");
    if (!pending?.verificationHash || !await matchesPassword(req.body.code, pending.verificationCodeHash)) return invalid();
    verificationHash = pending.verificationHash;
  } else {
    if (!/^[a-f0-9]{64}$/.test(token)) return invalid();
    verificationHash = digest(token);
    if (!await User.exists({ ...active(), verificationHash })) return invalid();
  }
  const passwordHash = await hashPassword(password);
  const user = await User.findOneAndUpdate({ ...active(), verificationHash }, {
    $set: { name: name.trim(), role, emailVerifiedAt: new Date(), passwordHash },
    $unset: clearVerification,
  }, { returnDocument: "after" });
  if (!user) return invalid();
  res.json({ email: user.email });
}

const verifyLimit = limit(15, {}, "verification");
router.post("/verify-email", verifyLimit, fields("token", "name", "password", "role"), finishSignup);
router.post("/verify-code", verifyLimit, fields("email", "code", "name", "password", "role"), finishSignup);

const byAccount = limit(10, {
  keyGenerator: req => digest(req.body.email.trim().toLowerCase()),
  skipSuccessfulRequests: true,
}, "account");

const loginLimit = limit(15, {}, "login");
const login = (admin, rotate = false) => async (req, res) => {
  const email = emailOf(req.body.email);
  const { password, newPassword } = req.body;
  const invalid = () => reject(res, "INVALID_LOGIN");
  if (!email || !password || password.length > 128) return invalid();
  const account = {
    email, emailVerifiedAt: { $ne: null },
    role: admin ? "admin" : { $in: ["buyer", "seller"] },
  };
  const user = await User.findOne(account).select("+passwordHash +temporaryPasswordExpires");
  if (!await matchesPassword(password, user?.passwordHash)) return invalid();
  const factor = admin && verifyAdminCode(email, req.body.otp);
  if (admin && !factor) return reject(res, "INVALID_LOGIN");
  if (user.temporaryPasswordExpires) {
    if (!admin || user.temporaryPasswordExpires <= new Date()) return invalid();
    if (!rotate) return reject(res, "CHANGE_REQUIRED");
    if (!validPassword(newPassword) || password === newPassword) return reject(res, "INVALID_PASSWORD");
  } else if (rotate) return invalid();

  const token = randomToken();
  const maxAge = admin ? 60 * minute : lifetime;
  const update = { sessionHash: digest(token), sessionExpires: new Date(Date.now() + maxAge) };
  if (admin) Object.assign(update, factor);
  if (rotate) update.passwordHash = await hashPassword(newPassword);
  // Recheck the credential and role atomically before issuing the cookie.
  const signedIn = await User.findOneAndUpdate({
    ...account, _id: user._id, passwordHash: user.passwordHash,
    // Consume a time step in the same database write that grants the session.
    ...(admin && { $or: [
      { adminKeyId: { $ne: factor.adminKeyId } },
      { adminStep: { $lt: factor.adminStep } },
    ] }),
    temporaryPasswordExpires: rotate ? { $gt: new Date() } : null,
  }, {
    $set: update, ...(rotate && { $unset: { temporaryPasswordExpires: 1 } }),
  }, { returnDocument: "after" });
  if (!signedIn) return invalid();
  res.cookie(admin ? adminCookie : cookie, token, { ...options, maxAge }).json({ user: profile(signedIn) });
};

const credentials = fields("email", "password");
router.post("/login", loginLimit, credentials, byAccount, login(false));
router.post("/admin/login", loginLimit, fields("email", "password", "otp"), byAccount, login(true));
router.post("/admin/activate", loginLimit, fields("email", "password", "newPassword", "otp"), byAccount, login(true, true));

const me = (req, res) => res.json({ user: profile(req.user) });
const sessionLimit = limit(600, {}, "session");
router.get("/me", sessionLimit, requireUser, me);
router.get("/admin/me", sessionLimit, requireAdmin, me);
router.use("/workspace", workspace);

const logout = name => async (req, res) => {
  const token = sessionToken(req, name);
  if (token) await User.updateOne({
    sessionHash: digest(token), role: name === adminCookie ? "admin" : { $in: ["buyer", "seller"] },
  }, { $unset: { sessionHash: 1, sessionExpires: 1 } });
  res.clearCookie(name, options).json({ success: true });
};
router.post("/logout", sessionLimit, fields(), logout(cookie));
router.post("/admin/logout", sessionLimit, fields(), logout(adminCookie));

router.use((_req, res) => res.status(404).json({ code: "NOT_FOUND", message: "Account route not found." }));
router.use(authError);

export default router;
