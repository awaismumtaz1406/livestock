import mongoose from "mongoose";
import { connectDB, databaseReady } from "./db.js";
import { env } from "./env.js";
import { smtpSettings } from "../services/mail.js";

let startup;
async function prepare() {
  if (env.production) {
    if (!env.webOrigin.startsWith("https://") || new URL(env.webOrigin).origin !== env.webOrigin) {
      throw new Error("Set WEB_ORIGIN to the HTTPS site origin without a trailing slash.");
    }
    smtpSettings();
  }
  await connectDB();
  if (env.production) {
    const hello = await mongoose.connection.db.command({ hello: 1 });
    if (!hello.setName && hello.msg !== "isdbgrid") {
      throw new Error("Reservations require a MongoDB replica set or sharded cluster.");
    }
  }
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
}

export function initialize() {
  if (!startup || (!databaseReady() && mongoose.connection.readyState === 0)) {
    startup = prepare().catch(error => { startup = undefined; throw error; });
  }
  return startup;
}
