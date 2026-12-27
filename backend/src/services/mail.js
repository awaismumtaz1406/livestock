import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import dns from "node:dns/promises";
import nodemailer from "nodemailer";
import { env } from "../config/env.js";

export const delivery = !env.production && process.env.MAIL_MODE === "local" ? "local" : "smtp";
export const verificationMinutes = 30;

export function smtpSettings(config = process.env) {
  const host = config.SMTP_HOST?.trim() || "smtp-relay.brevo.com";
  const port = Number(String(config.SMTP_PORT ?? "").trim() || 587);
  const flag = config.SMTP_SECURE?.trim().toLowerCase() || String(port === 465);
  const secure = flag === "true";
  const from = (config.SMTP_FROM || config.MAIL_FROM || "").trim();
  const auth = { user: config.SMTP_USER?.trim(), pass: config.SMTP_PASS?.trim() };
  if (!Number.isInteger(port) || port < 1 || port > 65535 ||
      !["true", "false"].includes(flag) || (port === 587 && secure) ||
      (port === 465 && !secure) || !auth.user || !auth.pass ||
      !/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(from)) {
    throw Object.assign(new Error("Check SMTP sender, credentials, port and TLS settings."), { code: "ECONFIG" });
  }
  return {
    from,
    options: {
      host, port, secure, requireTLS: !secure, auth,
      dnsTimeout: 3000, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    },
  };
}

export function verificationText(token, code) {
  const origin = new URL(env.webOrigin);
  if (env.production && origin.protocol !== "https:") throw new Error("HTTPS required");
  return [
    "Finish creating your Online Airtel account",
    "Verification code: " + code,
    "Enter this code on the signup page or open this private link:",
    origin.origin + "/verify-email#token=" + token,
    "Both options expire in " + verificationMinutes + " minutes. Use only the latest email.",
    "Never share your code or link. If you did not sign up, ignore this email.",
  ].join("\n\n");
}

export function mailError(error) {
  const known = ["ECONFIG", "EAUTH", "EDNS", "ECONNECTION", "ETIMEDOUT", "ESOCKET", "ETLS", "EENVELOPE", "EMESSAGE"];
  return {
    code: known.includes(error.code) ? error.code : "SEND_FAILED",
    status: Number.isInteger(error.responseCode) ? error.responseCode : undefined,
  };
}

async function sendSmtp(email, subject, text) {
  const { from, options } = smtpSettings();
  const message = {
    from: { name: "Online Airtel", address: from }, to: email, subject, text,
  };
  let result;
  try {
    result = await nodemailer.createTransport(options).sendMail(message);
  } catch (error) {
    // Only retry before connecting. A later failure could duplicate a delivered message.
    if (error.code !== "EDNS" || error.command !== "CONN") throw error;
    console.warn("SMTP DNS failed, retrying with the system resolver");
    const { address } = await dns.lookup(options.host, { family: 4 }).catch(() => { throw error; });
    result = await nodemailer.createTransport({
      ...options, host: address, tls: { servername: options.host },
    }).sendMail(message);
  }
  if (!result.accepted?.length) throw new Error("No accepted recipient");
  console.info("Verification email accepted by SMTP", {
    messageId: result.messageId, time: new Date().toISOString(),
  });
}

export async function sendVerification(email, token, code) {
  const text = verificationText(token, code);
  if (delivery === "local") {
    const folder = new URL("../../.mail/", import.meta.url);
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await writeFile(new URL(randomUUID() + ".txt", folder), "To: " + email + "\n\n" + text, { mode: 0o600 });
    return;
  }
  await sendSmtp(email, "Verify your Online Airtel email", text);
}

export async function sendTestEmail() {
  const { from } = smtpSettings();
  await sendSmtp(from, "Online Airtel verification delivery test",
    "Your SMTP test reached this mailbox. Sample verification code: 000000. " +
    "This test code cannot activate an account. No action is required.");
}
