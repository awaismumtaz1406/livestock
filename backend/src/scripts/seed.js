import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { seedMarketplace } from "./fixtures.js";

try {
  await connectDB();
  await seedMarketplace();
  console.log("Marketplace seeded in", mongoose.connection.name);
} finally {
  await mongoose.disconnect();
}
