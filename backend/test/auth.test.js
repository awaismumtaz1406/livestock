import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { once } from "node:events";
import { readdir, readFile, unlink } from "node:fs/promises";
import test from "node:test";
import mongoose from "mongoose";

process.env.MAIL_MODE = "local";
process.env.NODE_ENV = "test";
const { default: app } = await import("../src/app.js");
const { default: User } = await import("../src/models/User.js");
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
  const password = "a long unique test passphrase";
  const signup = await call("signup", 202, { email: email.toUpperCase() });
  assert.equal(signup.delivery, "local");
  const folder = new URL("../.mail/", import.meta.url);
  let token;
  for (const file of await readdir(folder)) {
    const url = new URL(file, folder);
    const mail = await readFile(url, "utf8");
    if (!mail.startsWith("To: " + email)) continue;
    token = mail.match(/#token=([a-f0-9]+)/)[1];
    await unlink(url);
  }
  assert.ok(token);
  const pending = await User.findOne({ email }).select("+verificationHash");
  assert.equal(pending.verificationHash, createHash("sha256").update(token).digest("hex"));
  await call("login", 401, { email, password });
  const data = { token, password, name: "Demo buyer", role: "buyer" };
  await call("verify-email", 400, { ...data, role: "admin" });
  await call("verify-email", 400, { ...data, password: "short" });
  await User.updateOne({ email }, { verificationExpires: new Date(0) });
  await call("verify-email", 400, data);
  await User.updateOne({ email }, { verificationExpires: new Date(Date.now() + 60000) });
  await call("verify-email", 200, data);
  await call("verify-email", 400, data);
  await call("signup", 202, { email });
  assert.equal(await User.countDocuments({ email }), 1);
  await call("login", 401, { email, password: "wrong" });
  await call("login", 403, { email, password }, "", "https://other.example");
  const login = await call("login", 200, { email, password });
  assert.match(login.cookie, /HttpOnly/);
  assert.match(login.cookie, /SameSite=Lax/);
  assert.deepEqual(Object.keys(login.user).sort(), ["email", "emailVerifiedAt", "id", "name", "role"]);
  const cookie = login.cookie.split(";")[0];
  const other = await User.create({ email: "another@example.com", name: "Other" });
  assert.equal((await call("me?id=" + other.id, 200, undefined, cookie)).user.email, email);
  await call("me", 401);
  const stored = await User.findOne({ email }).select("+passwordHash +sessionHash +verificationHash");
  assert.notEqual(stored.passwordHash, password);
  assert.ok(!cookie.includes(stored.sessionHash));
  assert.equal(stored.verificationHash, undefined);
  await call("logout", 200, {}, cookie);
  await call("me", 401, undefined, cookie);
});
