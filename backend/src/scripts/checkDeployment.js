// Run only against a disposable local replica set. No email or external services.
import mongoose from "mongoose";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";

const uri = "mongodb://127.0.0.1:27652/preview_" + randomUUID() + "?replicaSet=previewRS";
Object.assign(process.env, {
  NODE_ENV: "production", VERCEL: "1", MONGODB_URI: uri,
  WEB_ORIGIN: "https://preview.example.org",
  SMTP_HOST: "localhost", SMTP_FROM: "test@example.org", SMTP_USER: "test", SMTP_PASS: randomUUID(),
});
const { default: handler } = await import("../../../api/index.mjs");
const { default: User } = await import("../models/User.js");
const { default: Animal } = await import("../models/AnimalListing.js");
const { default: Order } = await import("../models/Order.js");
const { digest, cookie } = await import("../middleware/session.js");
const { seedMarketplace } = await import("./fixtures.js");
const server = createServer(handler).listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port + "/api/v1/";
try {
  const health = await fetch(base + "health/db");
  assert.equal(health.status, 200);
  assert.equal(mongoose.connection.name, uri.split("/").at(-1).split("?")[0]);
  await seedMarketplace();
  const token = digest(randomUUID());
  await User.create({
    name: "Buyer", role: "buyer", email: "buyer@example.org", emailVerifiedAt: new Date(),
    sessionHash: digest(token), sessionExpires: new Date(Date.now() + 60000),
  });
  const headers = {
    cookie: cookie + "=" + token, "Content-Type": "application/json",
    "Idempotency-Key": randomUUID(), "x-forwarded-for": "192.0.2.20", origin: process.env.WEB_ORIGIN,
  };
  const page = await fetch(base + "listings?limit=2&page=2", { headers });
  assert.equal((await page.json()).items.length, 2);
  const listing = await Animal.findOne({});
  const reserve = () => fetch(base + "orders/reserve", {
    method: "POST", headers, body: JSON.stringify({ listingId: listing.id, contact: "03001234567" }),
  });
  const noOrigin = await fetch(base + "orders/reserve", {
    method: "POST", headers: { cookie: headers.cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ listingId: listing.id, contact: "03001234567" }),
  });
  assert.equal(noOrigin.status, 403);
  assert.equal((await noOrigin.json()).code, "ORIGIN_BLOCKED");
  const failed = Order.prototype.save;
  Order.prototype.save = async () => { throw new Error("Simulated failure"); };
  assert.equal((await reserve()).status, 500);
  Order.prototype.save = failed;
  assert.equal((await Animal.findById(listing.id)).status, "available");
  const responses = await Promise.all([reserve(), reserve()]);
  for (const response of responses) assert.equal(response.status, 201);
  assert.deepEqual(await responses[0].json(), await responses[1].json());
  assert.equal(await Order.countDocuments(), 1);
  assert.equal((await Animal.findById(listing.id)).status, "reserved");
  assert.ok(await mongoose.model("RateCounter").countDocuments());
  console.log("Production handler, shared limits, rollback and concurrent reservation replay passed.");
} finally {
  server.close();
  if (mongoose.connection.readyState === 1 && mongoose.connection.name === uri.split("/").at(-1).split("?")[0]) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
}
