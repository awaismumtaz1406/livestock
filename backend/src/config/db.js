import mongoose from "mongoose";
import dns from "node:dns";
import { env } from "./env.js";

import { category, failure } from "./diagnostics.js";

let connecting;

const loopback = uri => /^mongodb:\/\/127\.0\.0\.1:\d+\//.test(uri);

export function connectionOptions(uri) {
  const options = { serverSelectionTimeoutMS: 8000, connectTimeoutMS: 8000,
    waitQueueTimeoutMS: 5000, socketTimeoutMS: 30000, maxPoolSize: 10, maxIdleTimeMS: 30000 };
  if (!loopback(uri)) {
    const params = new URLSearchParams(uri.split("?")[1]);
    for (const [name, value] of params) {
      const key = name.toLowerCase();
      if ((["tls", "ssl"].includes(key) && value !== "true") ||
          ["tlsinsecure", "tlsallowinvalidcertificates", "tlsallowinvalidhostnames"].includes(key)) {
        throw Object.assign(new Error("Secure MongoDB transport required"), { category: "CONFIG_DATABASE" });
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

export function requireApplicationRole(database, roles) {
  if (!Array.isArray(roles) || roles.length !== 1 || roles[0]?.role !== "readWrite" ||
      roles[0].db !== database || ["admin", "local", "config"].includes(database)) {
    throw Object.assign(new Error("A dedicated database-scoped readWrite user is required"), { category: "DB_ROLE" });
  }
}

async function openDatabase(uri) {
  const options = connectionOptions(uri);
  if (loopback(uri)) return mongoose.connect(uri, options);

  // Check the authenticated principal before Mongoose can create collections or indexes.
  const client = new mongoose.mongo.MongoClient(uri, options);
  try {
    await client.connect();
    const db = client.db();
    const status = await db.command({ connectionStatus: 1, showPrivileges: false });
    requireApplicationRole(db.databaseName, status.authInfo?.authenticatedUserRoles);
    mongoose.connection.setClient(client);
    return mongoose;
  } catch (error) {
    await client.close();
    throw error;
  }
}

export function connectDB(uri = env.mongodbUri) {
  if (!uri) throw failure("CONFIG_DATABASE");
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);
  if (!connecting && !env.production && uri.startsWith("mongodb+srv://") && process.env.LOCAL_DNS_SERVER) {
    // Some Windows VPNs expose a loopback resolver to Node that cannot resolve SRV records.
    dns.setServers([process.env.LOCAL_DNS_SERVER]);
  }
  connecting ??= openDatabase(uri)
    .catch(error => {
      // Keep raw driver diagnostics out of startup and CLI logs.
      throw failure(category(error));
    })
    .finally(() => { connecting = undefined; });
  return connecting;
}

export function databaseReady() {
  return mongoose.connection.readyState === 1;
}
