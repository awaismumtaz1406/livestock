import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import { env } from "../config/env.js";

const local = !env.production && process.env.MAIL_MODE === "local";
const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;
const port = Number(SMTP_PORT || 587);
const transport = SMTP_HOST && SMTP_USER && SMTP_PASS && MAIL_FROM && nodemailer.createTransport({
  host: SMTP_HOST, port, secure: port === 465, requireTLS: true,
  auth: { user: SMTP_USER, pass: SMTP_PASS },
  connectionTimeout: 10000, socketTimeout: 15000,
});

export const delivery = local ? "local" : "smtp";

export async function sendVerification(email, token) {
  const link = env.webOrigin + "/verify-email#token=" + token;
  const text = [
    "Finish creating your Online Airtel account",
    "Open this private link within 30 minutes to verify your email and choose a password.",
    link,
    "If you did not request an account, ignore this message.",
  ].join("\n\n");
  if (local) {
    const folder = new URL("../../.mail/", import.meta.url);
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await writeFile(new URL(randomUUID() + ".txt", folder), "To: " + email + "\n\n" + text, { mode: 0o600 });
    return;
  }
  if (!transport || (env.production && !env.webOrigin.startsWith("https://"))) {
    throw new Error("Configure SMTP and WEB_ORIGIN");
  }
  await transport.sendMail({ from: MAIL_FROM, to: email, subject: "Verify your Online Airtel email", text });
}
