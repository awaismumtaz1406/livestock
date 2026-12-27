import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { adminKeyId } from "../services/adminMfa.js";
import User from "../models/User.js";

// Database operator only. There is deliberately no public role assignment endpoint.
const email = process.argv[2]?.trim().toLowerCase();
if (!email || !email.includes("@")) throw new Error("Usage: npm run grant-admin -- <verified buyer email>");
if (!adminKeyId(email)) throw new Error("Provision a unique authenticator key for this account first.");
try {
  await connectDB();
  const account = await User.findOneAndUpdate({
    email, role: "buyer", emailVerifiedAt: { $ne: null }, passwordHash: { $exists: true },
  }, {
    $set: { role: "admin" }, $unset: { sessionHash: 1, sessionExpires: 1 },
  });
  if (!account) throw new Error("A verified buyer account is required. Use a dedicated admin account.");
  console.log("Admin access granted in", mongoose.connection.name, "to account", account.id, "Log in again.");
} finally {
  await mongoose.disconnect();
}
