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
import { testKeys } from "../test-support/otp.js";
import { adminKeyId } from "../src/services/adminMfa.js";
import Order from "../src/models/Order.js";

test("marketplace lifecycle and validation", async (t) => {
  process.env.CLOUDINARY_CLOUD_NAME = "demo";
  await connectDB("mongodb://127.0.0.1:27017/test_" + randomUUID());
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await seedMarketplace();
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  process.env.ADMIN_TOTP_KEYS = testKeys(["admin@example.org"]);
  async function identity(name, role) {
    const token = randomBytes(32).toString("hex");
    const user = await User.create({
      ...(role === "admin" && { adminKeyId: adminKeyId(name + "@example.org") }),
      name, role, email: name + "@example.org", emailVerifiedAt: new Date(),
      sessionHash: digest(token), sessionExpires: new Date(Date.now() + 60000),
    });
    return { id: user.id, cookie: (role === "admin" ? adminCookie : cookie) + "=" + token };
  }
  const seller = await identity("seller", "seller");
  const buyer = await identity("buyer", "buyer");
  const admin = await identity("admin", "admin");
  async function call(path, status = 200, body, actor = buyer, key) {
    const res = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/v1/" + path,
      body
        ? {
            method: "POST",
            headers: { "content-type": "application/json", cookie: actor?.cookie || "", ...(key && { "Idempotency-Key": key }) },
            body: JSON.stringify(body),
          }
        : { headers: { cookie: actor?.cookie || "" } },
    );
    assert.equal(res.status, status);
    if (status < 300 && path.startsWith("auth/workspace/") && !path.includes("apply")) {
      const expected = path.includes("reviews") && body ? 60 : 120;
      assert.equal(res.headers.get("ratelimit-policy"), expected + ";w=900");
    }
    return res.json();
  }
  assert.equal((await call("health/db")).connected, true);
  const endpoint = "http://127.0.0.1:" + server.address().port + "/api/v1/listings";
  for (const [body, headers, status] of [
    ["{", {}, 400],
    [JSON.stringify({ value: "a".repeat(102400) }), {}, 413],
    ["{}", { "content-encoding": "gzip" }, 415],
    ["{}", { origin: "https://unrelated.example" }, 403],
  ]) {
    const response = await fetch(endpoint, {
      method: "POST", body, headers: { "content-type": "application/json", ...headers },
    });
    assert.equal(response.status, status);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.ok((await response.json()).message);
  }
  const page = await call("listings?category=Goat&limit=1&page=2&sort=asc");
  await call("listings?page=-1", 400);
  await call("listings?ids=invalid", 400);
  await call("listings?category=unknown", 400);
  assert.equal((await call("listings?ids=")).items.length, 0);
  const saved = await call("listings?ids=" + page.items[0].id);
  assert.equal(saved.pagination.total, 1);
  assert.equal(saved.items[0].id, page.items[0].id);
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
    images: ["https://res.cloudinary.com/demo/image/upload/sample.jpg"],
  };
  const ws = "auth/workspace/";
  await call("listings", 401, sample, null);
  await call("listings", 403, sample, seller);
  await call(ws + "reviews", 403, undefined, buyer);
  const farm = { farmName: "Demo Ranch", city: "Bahawalpur" };
  const applyKey = randomUUID();
  await call(ws + "apply", 201, farm, seller, applyKey);
  await call(ws + "apply", 201, farm, seller, applyKey);
  await call(ws + "apply", 409, { ...farm, city: "Multan" }, seller, applyKey);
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
  const reviewKey = randomUUID();
  await call(ws + "reviews", 200, second, admin, reviewKey);
  await call(ws + "reviews", 200, second, admin, reviewKey);
  await call(ws + "reviews", 409, second, admin);
  await call("listings", 400, { ...sample, images: ["https://example.org/test.png"] }, seller);
  const listingKey = randomUUID();
  const create = () => call("listings", 201, { ...sample, sellerId: buyer.id }, seller, listingKey);
  const [item, duplicate] = await Promise.all([create(), create()]);
  assert.deepEqual(duplicate, item);
  await call("listings", 409, { ...sample, price: 180000 }, seller, listingKey);
  await call("listings", 400, sample, seller, "bad");
  await call(ws + "activity?orders=0", 400);
  const activity = await call(ws + "activity?listings=200", 200, undefined, seller);
  assert.equal(activity.pagination.listings.page, 1);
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
  const inquiryKey = randomUUID();
  const inquiry = await call("inquiries", 201, request, buyer, inquiryKey);
  assert.equal(inquiry.status, "pending");
  assert.deepEqual(await call("inquiries", 201, request, buyer, inquiryKey), inquiry);
  assert.notEqual((await call("inquiries", 201, request, seller, inquiryKey)).id, inquiry.id);
  const inbox = await call(ws + "activity?inquiries=99", 200, undefined, seller);
  assert.equal(inbox.inquiries.length, 2);
  assert.equal(inbox.inquiries[0].contact, request.contact);
  assert.equal(inbox.inquiries[0].listingId.title, item.title);
  assert.equal(inbox.pagination.inquiries.page, 1);
  assert.deepEqual((await call(ws + "activity?sellerId=" + seller.id)).inquiries, []);
  await call(ws + "activity?inquiries=0", 400);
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
  const orderKey = randomUUID();
  const orderReceipt = await call("orders/reserve", 201, seeded, buyer, orderKey);
  assert.deepEqual(await call("orders/reserve", 201, seeded, buyer, orderKey), orderReceipt);
  await call("orders/reserve", 409, order, buyer, orderKey);
  assert.equal(await Order.countDocuments(), 2);
  await seedMarketplace();
  assert.equal((await call("listings/" + seeded.listingId)).status, "reserved");
  assert.equal(await AnimalListing.countDocuments(), 8);
  await Order.insertMany(Array.from({ length: 11 }, () => ({
    buyerId: buyer.id, sellerId: seller.id, listingId: item.id, amount: 1,
    buyerName: "Fixture", buyerPhone: "03001234567",
  })));
  const p1 = await call(ws + "activity?orders=1");
  const p2 = await call(ws + "activity?orders=2&buyerId=" + seller.id);
  assert.equal(p1.orders.length, 10);
  assert.equal(p2.orders.length, 3);
  assert.equal(p2.pagination.orders.total, 13);
  assert.equal(new Set([...p1.orders, ...p2.orders].map(row => row._id)).size, 13);
  assert.equal((await call(ws + "activity?orders=2", 200, undefined, seller)).orders.length, 0);
  await AnimalListing.updateOne({ _id: items[1].id }, { status: "sold" });
  await call("orders/reserve", 409, { ...order, listingId: items[1].id });
});
