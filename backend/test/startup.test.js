import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";

Object.assign(process.env, {
  NODE_ENV: "production", READ_ONLY_DEMO: " 0\n", MONGODB_URI: " ",
  WEB_ORIGIN: " https://example.org/\n", SMTP_USER: "sender",
  SMTP_PASS: " test-key\n", SMTP_FROM: "sender@example.org", SMTP_PORT: "587", SMTP_SECURE: "false",
});
const { default: handler } = await import("../../api/index.mjs");
const { demoMode, env } = await import("../src/config/env.js");
const { category } = await import("../src/config/diagnostics.js");
const { smtpSettings } = await import("../src/services/mail.js");

test("normalize flags and configuration, reject invalid mode", () => {
  assert.equal(demoMode(), false);
  assert.equal(demoMode(" TRUE "), true);
  assert.throws(() => demoMode("unknown"), { category: "CONFIG_DEMO" });
  assert.equal(env.webOrigin, "https://example.org");
  assert.equal(smtpSettings().options.auth.pass, "test-key");
  assert.equal(category({ code: 18 }), "DB_AUTH");
  assert.equal(category({ name: "MongoServerSelectionError" }), "DB_NETWORK");
});

test("cold start retries failed setup and reports only safe diagnostics", async t => {
  const server = createServer(handler).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/api/v1/";
  for (const [pass, expected] of [["", "CONFIG_SMTP"], ["test-key", "CONFIG_DATABASE"]]) {
    process.env.SMTP_PASS = pass;
    const res = await fetch(url + "health/db");
    assert.equal(res.status, 503);
    const data = await res.json();
    assert.equal(data.code, expected);
    assert.equal(data.configured.MONGODB_URI, false);
    assert.equal(data.connected, false);
    assert.doesNotMatch(JSON.stringify(data), /test-key|example.org/);
    const session = await (await fetch(url + "auth/me")).json();
    assert.equal(session.code, expected);
    assert.equal(session.configured, undefined);
  }
});
