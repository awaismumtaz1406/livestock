import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { once } from "node:events";
import { readdir, readFile, unlink } from "node:fs/promises";
import test from "node:test";
import mongoose from "mongoose";
import { testKeys, testCode } from "../test-support/otp.js";
import express from "express";

process.env.MAIL_MODE = "local";
process.env.NODE_ENV = "test";
const { default: app } = await import("../src/app.js");
const { default: User } = await import("../src/models/User.js");
const { limit } = await import("../src/middleware/authGuard.js");
const { connectDB } = await import("../src/config/db.js");

test("verified accounts, isolation, expiry and revocation", async t => {
  await connectDB("mongodb://127.0.0.1:27017/test_" + randomUUID());
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await once(server, "listening");
  await User.init();
  async function call(route, status, data, cookie = "", origin) {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/auth/" + route, {
      method: data ? "POST" : "GET",
      body: JSON.stringify(data),
      headers: { "Content-Type": "application/json", cookie, ...(origin && { origin }) },
    });
    const body = await response.json();
    assert.equal(response.status, status, JSON.stringify(body));
    return { ...body, cookie: response.headers.get("set-cookie") };
  }
  const email = randomUUID() + "@example.com";
  const password = "a long unique test passphrase! '$#";
  const rejected = await call("signup", 400, { email: { value: email } });
  assert.equal(rejected.code, "INVALID_REQUEST");
  assert.equal((await call("signup", 400, { email, role: "admin" })).code, "INVALID_REQUEST");
  assert.equal((await call("signup", 400, { email: [email] })).code, "INVALID_REQUEST");
  assert.equal(await User.countDocuments(), 0);
  const signup = await call("signup", 202, { email: email.toUpperCase() });
  assert.equal(signup.delivery, "local");
  const folder = new URL("../.mail/", import.meta.url);
  let token, code;
  for (const file of await readdir(folder)) {
    const url = new URL(file, folder);
    const mail = await readFile(url, "utf8");
    if (!mail.startsWith("To: " + email)) continue;
    code = mail.match(/Verification code: ([0-9]{6})/)[1];
    token = mail.match(/#token=([a-f0-9]+)/)[1];
    await unlink(url);
  }
  assert.ok(token);
  const pending = await User.findOne({ email }).select("+verificationHash");
  assert.equal(pending.verificationHash, createHash("sha256").update(token).digest("hex"));
  const pendingLogin = await call("login", 401, { email, password });
  assert.equal(pendingLogin.code, "INVALID_LOGIN");
  assert.equal((await call("login", 400, { email, password: {} })).code, "INVALID_REQUEST");
  assert.equal((await call("login", 400, { email: { value: email }, password })).code, "INVALID_REQUEST");
  const data = { token, password, name: "Demo buyer", role: "buyer" };
  assert.equal((await call("verify-email", 400, { ...data, role: "admin" })).code, "INVALID_PROFILE");
  assert.equal((await call("verify-email", 400, { ...data, token: [token] })).code, "INVALID_REQUEST");
  assert.equal((await call("verify-email", 400, { ...data, password: " ".repeat(20) })).code, "INVALID_PASSWORD");
  await call("verify-email", 400, { ...data, password: "short" });
  await User.updateOne({ email }, { verificationExpires: new Date(0) });
  await call("verify-email", 400, data);
  await User.updateOne({ email }, { verificationExpires: new Date(Date.now() + 60000) });
  const codeData = { email, code, password, name: data.name, role: data.role };
  const wrong = code === "000000" ? "111111" : "000000";
  for (let n = 0; n < 5; n++) await call("verify-code", 400, { ...codeData, code: wrong });
  await call("verify-code", 400, codeData);
  await call("verify-email", 200, data);
  assert.equal((await User.findOne({ email }).select("+verificationCodeHash")).verificationCodeHash, undefined);
  await call("verify-email", 400, data);
  await call("signup", 202, { email });
  assert.equal(await User.countDocuments({ email }), 1);
  assert.deepEqual(await call("login", 401, { email, password: "wrong" }), pendingLogin);
  await call("login", 403, { email, password }, "", "https://other.example");
  await call("admin/login", 401, { email, password, otp: "000000" });
  const login = await call("login", 200, { email, password });
  assert.match(login.cookie, /HttpOnly/);
  assert.match(login.cookie, /SameSite=Lax/);
  assert.deepEqual(Object.keys(login.user).sort(), ["email", "emailVerifiedAt", "id", "name", "role"]);
  const cookie = login.cookie.split(";")[0];
  const other = await User.create({ email: "another@example.com", name: "Other" });
  assert.equal((await call("me?id=" + other.id, 200, undefined, cookie)).user.email, email);
  await call("me", 401);
  await call("me", 401, undefined, "airtel_session=invalid");
  const stored = await User.findOne({ email }).select("+passwordHash +sessionHash +verificationHash");
  assert.notEqual(stored.passwordHash, password);
  assert.ok(!cookie.includes(stored.sessionHash));
  assert.equal(stored.verificationHash, undefined);
  const { hashPassword } = await import("../src/services/passwords.js");
  const operator = "operator@example.org";
  process.env.ADMIN_TOTP_KEYS = testKeys([operator]);
  const admin = { email: operator, password: randomUUID(), otp: testCode(operator) };
  const credentials = { ...admin, newPassword: randomUUID() };
  await User.create({
    name: "Operator", email: admin.email, role: "admin", emailVerifiedAt: new Date(),
    passwordHash: await hashPassword(admin.password), temporaryPasswordExpires: new Date(0),
  });
  await call("admin/login", 401, admin);
  await User.updateOne({ email: admin.email }, { temporaryPasswordExpires: new Date(Date.now() + 60000) });
  await call("login", 401, { email: operator, password: admin.password });
  const challenge = await call("admin/login", 403, admin);
  assert.equal(challenge.code, "CHANGE_REQUIRED");
  assert.equal(challenge.cookie, null);
  await call("admin/activate", 400, { ...admin, newPassword: "short" });
  const activated = await call("admin/activate", 200, credentials);
  const adminSession = activated.cookie.split(";")[0];
  assert.match(adminSession, /^airtel_session_admin=/);
  await call("admin/activate", 401, credentials);
  await call("admin/login", 401, { ...admin, password: credentials.newPassword });
  await call("admin/login", 401, admin);
  await call("admin/me", 403, undefined, cookie);
  await call("me", 401, undefined, adminSession);
  await call("workspace/reviews", 200, undefined, adminSession);
  const renewed = await call("admin/login", 200, { email: admin.email, password: credentials.newPassword, otp: testCode(operator, 30000) });
  await call("admin/me", 401, undefined, adminSession);
  const renewedCookie = renewed.cookie.split(";")[0];
  await call("admin/me", 200, undefined, renewedCookie);
  const keys = process.env.ADMIN_TOTP_KEYS;
  delete process.env.ADMIN_TOTP_KEYS;
  await call("admin/me", 401, undefined, renewedCookie);
  process.env.ADMIN_TOTP_KEYS = testKeys([operator]);
  await call("workspace/reviews", 401, undefined, renewedCookie);
  process.env.ADMIN_TOTP_KEYS = keys;
  await call("admin/logout", 200, {}, renewedCookie);
  await call("workspace/reviews", 401, undefined, renewedCookie);
  await call("me", 200, undefined, cookie);
  await call("logout", 200, {}, cookie);
  await call("me", 401, undefined, cookie);
});

test("malformed requests have safe, consistent responses", async t => {
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/api/v1/auth/login";
  for (const [body, type, status, code] of [
    ['{"password":"private-value"', "application/json", 400, "INVALID_REQUEST"],
    ["private-value", "text/plain", 415, "JSON_REQUIRED"],
    [JSON.stringify({ email: "private-value".repeat(500) }), "application/json", 413, "BODY_TOO_LARGE"],
  ]) {
    const res = await fetch(url, { method: "POST", headers: { "content-type": type }, body });
    assert.equal(res.status, status);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.get("access-control-allow-origin"), null);
    const error = await res.json();
    assert.equal(error.code, code);
    assert.ok(!JSON.stringify(error).includes("private-value"));
  }
});

test("request limiter returns a retry interval and a fixed public error", async t => {
  const isolated = express();
  isolated.get("/", limit(1), (_req, res) => res.sendStatus(204));
  const server = isolated.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port;
  assert.equal((await fetch(url)).status, 204);
  const response = await fetch(url);
  assert.equal(response.status, 429);
  assert.ok(Number(response.headers.get("retry-after")) > 0);
  assert.equal((await response.json()).code, "RATE_LIMITED");
});
