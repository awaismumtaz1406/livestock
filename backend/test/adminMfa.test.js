import assert from "node:assert/strict";
import test from "node:test";
import { testKeys, testCode } from "../test-support/otp.js";
import { adminKeyId, verifyAdminCode } from "../src/services/adminMfa.js";

test("admin verification fails closed on missing, malformed or shared configuration", () => {
  const email = "operator@example.org";
  for (const value of ["", "{}", "invalid", "null", JSON.stringify({ [email]: "short" })]) {
    process.env.ADMIN_TOTP_KEYS = value;
    assert.equal(verifyAdminCode(email, "123456"), null);
    assert.equal(adminKeyId(email), null);
  }
  const keys = JSON.parse(testKeys([email]));
  process.env.ADMIN_TOTP_KEYS = JSON.stringify({ ...keys, other: keys[email] });
  assert.equal(adminKeyId(email), null);
  process.env.ADMIN_TOTP_KEYS = JSON.stringify(keys);
  const factor = verifyAdminCode(email, testCode(email));
  assert.ok(Number.isInteger(factor.adminStep));
  assert.equal(verifyAdminCode(email, undefined), null);
  assert.equal(verifyAdminCode(email, "12345"), null);
  assert.equal(verifyAdminCode("other", testCode(email)), null);
  process.env.ADMIN_TOTP_KEYS = testKeys([email]);
  assert.notEqual(adminKeyId(email), factor.adminKeyId);
});
