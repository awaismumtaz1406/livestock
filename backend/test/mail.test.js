import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import dns from "node:dns/promises";
import { randomUUID } from "node:crypto";

process.env.MAIL_MODE = "smtp";
const settings = {
  SMTP_USER: "example", SMTP_PASS: randomUUID(), SMTP_FROM: "sender@example.org",
  SMTP_PORT: "587", SMTP_HOST: "smtp-relay.brevo.com", SMTP_SECURE: "false",
};
Object.assign(process.env, settings);
const { smtpSettings, sendTestEmail, sendVerification, mailError } = await import("../src/services/mail.js");

test("Brevo defaults require STARTTLS and reject invalid TLS options", () => {
  const { options } = smtpSettings({ ...settings, SMTP_HOST: "", SMTP_PORT: "", SMTP_SECURE: "" });
  assert.equal(options.port, 587);
  assert.equal(options.host, "smtp-relay.brevo.com");
  assert.equal(options.secure, false);
  assert.equal(options.requireTLS, true);
  assert.equal(smtpSettings({ ...settings, SMTP_PORT: "465", SMTP_SECURE: "true" }).options.secure, true);
  for (const patch of [{ SMTP_PASS: "" }, { SMTP_SECURE: "true" }, { SMTP_PORT: "bad" }, { SMTP_SECURE: "no" }]) {
    assert.throws(() => smtpSettings({ ...settings, ...patch }), { code: "ECONFIG" });
  }
  assert.deepEqual(mailError({ code: "EAUTH", responseCode: 535, message: "hidden" }), { code: "EAUTH", status: 535 });
});

test("verification goes to the applicant and the smoke test only to the sender", async t => {
  const sent = [];
  t.mock.method(nodemailer, "createTransport", () => ({
    async sendMail(mail) {
      sent.push(mail);
      return { accepted: [mail.to] };
    },
  }));
  await sendVerification("buyer@example.org", "a".repeat(64), "012345");
  await sendTestEmail();
  assert.equal(sent.length, 2);
  assert.equal(sent[0].from.address, settings.SMTP_FROM);
  assert.equal(sent[0].to, "buyer@example.org");
  assert.match(sent[0].text, /Verification code: 012345/);
  assert.ok(sent[0].text.includes("/verify-email#token=" + "a".repeat(64)));
  assert.equal(sent[1].to, settings.SMTP_FROM);
  assert.ok(!sent[1].text.includes("#token="));
});

test("DNS fallback preserves STARTTLS and checks the relay certificate by hostname", async t => {
  const lookup = t.mock.method(dns, "lookup", async () => ({ address: "192.0.2.1" }));
  const configs = [];
  t.mock.method(nodemailer, "createTransport", config => {
    configs.push(config);
    return { async sendMail(mail) {
      if (configs.length === 1) throw Object.assign(new Error(), { code: "EDNS", command: "CONN" });
      return { accepted: [mail.to] };
    } };
  });
  await sendTestEmail();
  assert.equal(lookup.mock.calls[0].arguments[0], settings.SMTP_HOST);
  assert.equal(configs.length, 2);
  assert.equal(configs[1].host, "192.0.2.1");
  assert.equal(configs[1].tls.servername, settings.SMTP_HOST);
  assert.equal(configs[1].requireTLS, true);
});

test("never repeat a send after an uncertain SMTP response", async t => {
  const create = t.mock.method(nodemailer, "createTransport", () => ({
    async sendMail() { throw Object.assign(new Error(), { code: "ETIMEDOUT", command: "DATA" }); },
  }));
  await assert.rejects(sendTestEmail(), { code: "ETIMEDOUT" });
  assert.equal(create.mock.callCount(), 1);
});
