import mongoose from "mongoose";
import dns from "node:dns";
import { env } from "./env.js";

let connecting;
mongoose.connection.on("error", (error) => {
  console.error("MongoDB connection error", error.name);
});

export function connectDB(uri = env.mongodbUri) {
  if (!uri) throw new Error("MONGODB_URI is required");
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);
  if (!connecting && !env.production && uri.startsWith("mongodb+srv://") && process.env.LOCAL_DNS_SERVER) {
    // Some Windows VPNs expose a loopback resolver to Node that cannot resolve SRV records.
    dns.setServers([process.env.LOCAL_DNS_SERVER]);
  }
  connecting ??= mongoose.connect(uri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 10, maxIdleTimeMS: 30000 })
    .catch(error => {
      // Keep raw driver diagnostics out of startup and CLI logs.
      const failure = new Error("MongoDB connection failed. Check network access and database credentials.");
      failure.name = error.name;
      throw failure;
    })
    .finally(() => { connecting = undefined; });
  return connecting;
}

export function databaseReady() {
  return mongoose.connection.readyState === 1;
}
