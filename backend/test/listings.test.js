import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import app from "../src/app.js";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { connectDB } from "../src/config/db.js";
import { seedMarketplace } from "../src/scripts/fixtures.js";
import AnimalListing from "../src/models/AnimalListing.js";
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
  async function call(path, status = 200, body) {
    const res = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/v1/" + path,
      body
        ? {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }
        : {},
    );
    assert.equal(res.status, status);
    return res.json();
  }
  assert.equal((await call("health/db")).connected, true);
  const page = await call("listings?category=Goat&limit=1&page=2&sort=asc");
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
  const item = await call("listings", 201, sample);
  assert.equal(item.seller.verified, false);
  assert.deepEqual(await call("listings/" + item.id), item);
  assert.deepEqual(
    (await call("listings?city=Bahawalpur&search=sample")).items,
    [item],
  );
  await call("listings", 400, { ...sample, price: -1 });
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
  await call("orders/reserve", 400, { ...order, contact: "bad" });
  await call("orders/reserve", 404, { ...order, listingId: "missing" });
  assert.equal((await call("listings/" + item.id)).status, "available");
  const responses = await Promise.all([1, 2].map(() =>
    fetch("http://127.0.0.1:" + server.address().port + "/api/v1/orders/reserve", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(order),
    }),
  ));
  assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409]);
  const receipt = await responses.find((r) => r.ok).json();
  assert.equal(await Order.countDocuments(), 1);
  const persisted = await Order.findById(receipt.id);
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
