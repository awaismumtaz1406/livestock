import { createHash } from "node:crypto";
import { TOTP } from "otpauth";

// Secrets are provisioned out of band, separate from the password database.
function keyFor(email) {
  try {
    const keys = JSON.parse(process.env.ADMIN_TOTP_KEYS || "{}");
    const key = keys[email];
    if (typeof key !== "string" || !/^[A-Z2-7]{32}$/.test(key)) return null;
    if (Object.values(keys).filter(value => value === key).length !== 1) return null;
    return key;
  } catch {
    return null;
  }
}

export function adminKeyId(email) {
  const key = keyFor(email);
  return key && createHash("sha256").update(key).digest("hex");
}

export function verifyAdminCode(email, token, timestamp = Date.now()) {
  const secret = keyFor(email);
  if (!secret || typeof token !== "string" || !/^\d{6}$/.test(token)) return null;
  const totp = new TOTP({ secret, digits: 6, period: 30, algorithm: "SHA1" });
  const delta = totp.validate({ token, timestamp, window: 1 });
  if (delta === null) return null;
  return { adminKeyId: adminKeyId(email), adminStep: totp.counter({ timestamp }) + delta };
}
