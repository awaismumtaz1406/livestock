import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import app from "../src/app.js";
test("marketplace lifecycle and validation", async (t) => {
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
    (await call("listings?city=Islamabad&search=sample")).items,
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
  const receipt = await call("orders/reserve", 201, order);
  assert.ok(receipt.id);
  assert.equal(receipt.listingId, item.id);
  assert.equal(receipt.status, "pending");
  assert.equal((await call("listings/" + item.id)).status, "reserved");
  await call("orders/reserve", 409, order);
  await call("inquiries", 409, { ...request, type: "Reserve" });
});
