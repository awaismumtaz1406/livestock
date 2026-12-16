import test from "node:test";
import assert from "node:assert/strict";
import { validPassword, hashPassword, matchesPassword } from "../src/services/passwords.js";

test("password policy counts characters and rejects blank and oversized input", () => {
  for (const value of [null, {}, " ", " ".repeat(20), "x".repeat(14), "x".repeat(129)]) {
    assert.equal(validPassword(value), false);
  }
  assert.ok(validPassword("x".repeat(15)));
  assert.ok(validPassword("x".repeat(128)));
});

test("salted hashes preserve exact input and fail closed for corrupt credentials", async () => {
  const value = " Exact test phrase ";
  const hash = await hashPassword(value);
  assert.notEqual(await hashPassword(value), hash);
  assert.ok(await matchesPassword(value, hash));
  assert.equal(await matchesPassword(value.trim(), hash), false);
  assert.equal(await matchesPassword(value, "bad:hash"), false);
});
