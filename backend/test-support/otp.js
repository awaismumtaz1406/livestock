import { Secret, TOTP } from "otpauth";

export function testKeys(emails) {
  return JSON.stringify(Object.fromEntries(emails.map(email => [email, new Secret({ size: 20 }).base32])));
}

export function testCode(email, offset = 0) {
  const secret = JSON.parse(process.env.ADMIN_TOTP_KEYS)[email];
  return new TOTP({ secret }).generate({ timestamp: Date.now() + offset });
}
