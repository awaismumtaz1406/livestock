import mongoose from "mongoose";

export default async function cleanup() {
  const name = process.env.E2E_DATABASE;
  if (!/^e2e_[a-f0-9-]{36}$/.test(name)) throw new Error("Invalid test database");
  const db = await mongoose.createConnection("mongodb://127.0.0.1:27017/" + name).asPromise();
  try {
    await db.dropDatabase();
  } finally {
    await db.close();
  }
}
