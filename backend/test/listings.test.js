import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import app from "../src/app.js";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { connectDB } from "../src/config/db.js";
import { seedMarketplace } from "../src/scripts/fixtures.js";
import AnimalListing from "../src/models/AnimalListing.js";
import User from "../src/models/User.js";
import { adminCookie, cookie, digest } from "../src/middleware/session.js";
import { randomBytes } from "node:crypto";
import Order from "../src/models/Order.js";

test("marketplace lifecycle and validation", async (t) => {
  await connectDB("mongodb://127.0.0.1:27017/test_" + randomUUID());
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await seedMarketplace();
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  async function identity(name, role) {
    const token = randomBytes(32).toString("hex");
    const user = await User.create({
      name, role, email: name + "@example.org", emailVerifiedAt: new Date(),
      sessionHash: digest(token), sessionExpires: new Date(Date.now() + 60000),
    });
    return { id: user.id, cookie: (role === "admin" ? adminCookie : cookie) + "=" + token };
  }
  const seller = await identity("seller", "seller");
  const buyer = await identity("buyer", "buyer");
  const admin = await identity("admin", "admin");
  async function call(path, status = 200, body, actor = buyer) {
    const res = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/v1/" + path,
      body
        ? {
            method: "POST",
            headers: { "content-type": "application/json", cookie: actor?.cookie || "" },
            body: JSON.stringify(body),
          }
        : { headers: { cookie: actor?.cookie || "" } },
    );
    assert.equal(res.status, status);
    return res.json();
  }
  assert.equal((await call("health/db")).connected, true);
  const page = await call("listings?category=Goat&limit=1&page=2&sort=asc");
  const preview = (await call("listings", 200, undefined, null)).items[0];
  assert.equal(preview.seller, undefined);
  assert.equal(preview.weightKg, undefined);
  await call("listings/" + preview.id, 401, undefined, null);
  await call("listings/" + preview.id, 401, undefined, admin);
  assert.ok((await call("listings/" + preview.id)).seller);
  assert.equal(page.items[0].breed, "Kamori");
  assert.equal(page.pagination.total, 2);
  await call("listings?limit=0", 400);
  const { items } = await call(
    "listings?category=Cattle&minPrice=200000&maxPrice=250000&sort=asc",
  );
  assert.deepEqual(
    items.map((i) => i.price),
    [218000, 245000],
  );
  const sample = {
    ...items[0],
    title: "Sample Test",
    images: ["https://example.org/test.png"],
  };
  const ws = "auth/workspace/";
  await call("listings", 401, sample, null);
  await call("listings", 403, sample, seller);
  await call(ws + "reviews", 403, undefined, buyer);
  const farm = { farmName: "Demo Ranch", city: "Bahawalpur" };
  await call(ws + "apply", 201, farm, seller);
  await call(ws + "apply", 409, farm, seller);
  await call("listings", 403, sample, seller);
  const review = async () => {
    const [entry] = (await call(ws + "reviews", 200, undefined, admin)).pending;
    return { sellerId: seller.id, applicationId: entry.sellerProfile.applicationId, decision: "verified", note: "" };
  };
  const first = await review();
  await call(ws + "reviews", 403, first, seller);
  await call(ws + "reviews", 200, { ...first, decision: "rejected", note: "Confirm location" }, admin);
  await call(ws + "apply", 201, farm, seller);
  await call(ws + "reviews", 409, first, admin);
  const second = await review();
  await call(ws + "reviews", 200, second, admin);
  await call(ws + "reviews", 409, second, admin);
  const item = await call("listings", 201, { ...sample, sellerId: buyer.id }, seller);
  assert.equal(item.seller.verified, true);
  assert.equal(item.seller.name, farm.farmName);
  assert.equal((await call(ws + "activity", 200, undefined, seller)).listings.length, 1);
  assert.equal((await call(ws + "activity")).listings.length, 0);
  assert.deepEqual(await call("listings/" + item.id), item);
  assert.deepEqual(
    (await call("listings?city=Bahawalpur&search=sample")).items,
    [item],
  );
  await call("listings", 400, { ...sample, price: -1 }, seller);
  await call("listings?minPrice=50&maxPrice=10", 400);
  await call("listings/missing", 404);
  const request = {
    listingId: item.id,
    type: "Inquire",
    contact: "03001234567",
  };
  assert.equal((await call("inquiries", 201, request)).status, "pending");
  await call("inquiries", 400, { ...request, contact: "" });

  const order = { listingId: item.id, contact: request.contact };
  await call("orders/reserve", 401, order, null);
  await call("orders/reserve", 403, order, seller);
  await call("orders/reserve", 400, { ...order, contact: "bad" });
  await call("orders/reserve", 404, { ...order, listingId: "missing" });
  assert.equal((await call("listings/" + item.id)).status, "available");
  const responses = await Promise.all([1, 2].map(() =>
    fetch("http://127.0.0.1:" + server.address().port + "/api/v1/orders/reserve", {
      method: "POST", headers: { "content-type": "application/json", cookie: buyer.cookie }, body: JSON.stringify(order),
    }),
  ));
  assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409]);
  const receipt = await responses.find((r) => r.ok).json();
  assert.equal(await Order.countDocuments(), 1);
  const persisted = await Order.findById(receipt.id);
  assert.equal(persisted.buyerId.toString(), buyer.id);
  assert.equal(persisted.sellerId.toString(), seller.id);
  assert.equal((await call(ws + "activity")).orders.length, 1);
  assert.equal((await call(ws + "activity", 200, undefined, seller)).incoming.length, 1);
  await call(ws + "activity", 401, undefined, admin);
  assert.equal(persisted.amount, item.price);
  assert.equal(persisted.status, "pending_payment");
  assert.equal(persisted.buyerPhone, request.contact);
  assert.ok(receipt.id);
  assert.equal(receipt.listingId, item.id);
  assert.equal(receipt.status, "pending");
  assert.equal((await call("listings/" + item.id)).status, "reserved");
  await call("orders/reserve", 409, order);
  await call("inquiries", 409, { ...request, type: "Reserve" });

  const seeded = { ...order, listingId: items[0].id };
  const save = t.mock.method(Order.prototype, "save", async () => { throw new Error("write failed"); });
  await call("orders/reserve", 500, seeded);
  save.mock.restore();
  assert.equal((await call("listings/" + seeded.listingId)).status, "available");
  await call("orders/reserve", 201, seeded);
  await seedMarketplace();
  assert.equal((await call("listings/" + seeded.listingId)).status, "reserved");
  assert.equal(await AnimalListing.countDocuments(), 8);
  await AnimalListing.updateOne({ _id: items[1].id }, { status: "sold" });
  await call("orders/reserve", 409, { ...order, listingId: items[1].id });
});
