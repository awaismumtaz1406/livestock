import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const key = (password, salt) => derive(password, salt, 64, {
  N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024,
});

export function validPassword(value) {
  return typeof value === "string" && !!value.trim() &&
    Array.from(value).length >= 15 && value.length <= 128;
}

export async function hashPassword(password) {
  const salt = randomBytes(32).toString("hex");
  return salt + ":" + (await key(password, salt)).toString("hex");
}

export async function matchesPassword(password, stored) {
  const valid = /^[a-f0-9]{64}:[a-f0-9]{128}$/.test(stored);
  // Unknown accounts take the same expensive derivation path.
  const salt = valid ? stored.slice(0, 64) : randomBytes(32).toString("hex");
  const actual = await key(password, salt);
  return valid && timingSafeEqual(actual, Buffer.from(stored.slice(65), "hex"));
}
