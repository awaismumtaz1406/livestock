import mongoose from "mongoose";
import dns from "node:dns";
import { env } from "./env.js";

let connecting;

export function connectionOptions(uri, production) {
  const local = /^mongodb:\/\/127\.0\.0\.1:\d+\//.test(uri);
  const options = { serverSelectionTimeoutMS: 8000, connectTimeoutMS: 8000,
    waitQueueTimeoutMS: 5000, socketTimeoutMS: 30000, maxPoolSize: 10, maxIdleTimeMS: 30000 };
  if (production && !local) {
    const params = new URLSearchParams(uri.split("?")[1]);
    for (const [name, value] of params) {
      const key = name.toLowerCase();
      if ((["tls", "ssl"].includes(key) && value !== "true") ||
          ["tlsinsecure", "tlsallowinvalidcertificates", "tlsallowinvalidhostnames"].includes(key)) {
        throw new Error("Secure MongoDB transport required");
      }
    }
    options.tls = true;
  }
  return options;
}

mongoose.connection.on("disconnected", () => {
  if (env.production) console.warn("MongoDB disconnected");
});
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
  connecting ??= mongoose.connect(uri, connectionOptions(uri, env.production))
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
