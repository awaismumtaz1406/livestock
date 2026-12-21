import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import mongoose from "mongoose";
import handler from "../../api/index.mjs";

test("explicit preview blocks marketplace access without MongoDB, SMTP or writes", async t => {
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
  await get("listings?limit=6&page=2", 403);
  await get("listings/012345678901234567890123", 403);
  for (const path of ["auth/signup", "auth/login", "listings", "orders/reserve", "auth/workspace/reviews"]) {
    assert.equal((await get(path, 403, "POST")).code, "READ_ONLY");
  }
  assert.equal(mongoose.connection.readyState, 0);
});
