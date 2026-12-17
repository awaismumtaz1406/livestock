import mongoose from "mongoose";
import { env } from "./env.js";

let connecting;
mongoose.connection.on("error", (error) => {
  console.error("MongoDB connection error", error.name);
});

export function connectDB(uri = env.mongodbUri) {
  if (!uri) throw new Error("MONGODB_URI is required");
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);
  connecting ??= mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, maxPoolSize: 10, maxIdleTimeMS: 30000 })
    .finally(() => { connecting = undefined; });
  return connecting;
}

export function databaseReady() {
  return mongoose.connection.readyState === 1;
}
