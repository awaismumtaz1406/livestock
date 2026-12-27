import { mailError, sendTestEmail } from "../services/mail.js";

try {
  await sendTestEmail();
  console.log("Check Brevo transactional logs and the sender inbox.");
} catch (error) {
  console.error("SMTP test failed", mailError(error));
  process.exitCode = 1;
}
