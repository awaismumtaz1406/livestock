import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import mongoose from "mongoose";
import handler from "../../api/index.mjs";

test("explicit preview serves only guest samples without MongoDB, SMTP or writes", async t => {
  process.env.READ_ONLY_DEMO = "1";
  const server = createServer(handler).listen(0, "127.0.0.1");
  t.after(() => { server.close(); delete process.env.READ_ONLY_DEMO; });
  await once(server, "listening");
  async function get(path, status = 200, method = "GET") {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/" + path, { method });
    assert.equal(response.status, status);
    assert.equal(response.headers.has("set-cookie"), false);
    return response.json();
  }
  assert.equal((await get("health")).demo, true);
  assert.equal((await get("health/db", 503)).connected, false);
  assert.deepEqual(await get("auth/admin/me"), { user: null, demo: true });
  const page = await get("listings?limit=6&page=2");
  assert.equal(page.items.length, 1);
  assert.equal(page.pagination.total, 7);
  assert.equal(page.items[0].farm, undefined);
  assert.equal((await get("listings?ids=" + page.items[0].id)).items.length, 1);
  assert.equal((await get("listings?ids=")).items.length, 0);
  assert.equal((await get("listings?category=Goat&sort=asc")).items[0].price, 78000);
  assert.equal((await get("listings?city=Lahore&search=ravi&minPrice=80000")).items.length, 1);
  await get("listings?limit=999", 400);
  await get("listings/" + page.items[0].id, 403);
  for (const path of ["auth/signup", "auth/login", "listings", "orders/reserve", "auth/workspace/reviews"]) {
    assert.equal((await get(path, 403, "POST")).code, "READ_ONLY");
  }
  assert.equal(mongoose.connection.readyState, 0);
});
