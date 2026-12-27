import mongoose from "mongoose";
import { connectDB, databaseReady } from "./db.js";
import { env } from "./env.js";
import { smtpSettings } from "../services/mail.js";

import { failure } from "./diagnostics.js";

let startup;
let ready = false;
async function prepare() {
  if (env.production) {
    if (!env.webOrigin.startsWith("https:") || URL.parse(env.webOrigin)?.origin !== env.webOrigin) {
      throw failure("CONFIG_ORIGIN");
    }
    try { smtpSettings(); } catch { throw failure("CONFIG_SMTP"); }
  }
  await connectDB();
  if (env.production) {
    const hello = await mongoose.connection.db.command({ hello: 1 });
    if (!hello.setName && hello.msg !== "isdbgrid") {
      throw failure("DB_TOPOLOGY");
    }
  }
  try {
    await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  } catch {
    throw failure("DB_INDEX");
  }
  ready = true;
}

export function initialize() {
  if (startup) return startup;
  if (ready && databaseReady()) return Promise.resolve();
  ready = false;
  startup = prepare().finally(() => { startup = undefined; });
  return startup;
}
