import test from "node:test";
import assert from "node:assert/strict";
import { connectionOptions } from "../src/config/db.js";

test("remote production connections require TLS and bounded waits", () => {
  const uri = "mongodb+srv://cluster.example.invalid/staging";
  const opts = connectionOptions(uri, true);
  assert.equal(opts.tls, true);
  assert.ok(opts.waitQueueTimeoutMS > 0 && opts.socketTimeoutMS > 0);
  for (const option of ["tls=false", "ssl=false", "tlsAllowInvalidCertificates=true", "tlsInsecure=true"]) {
    assert.throws(() => connectionOptions(uri + "?" + option, true), /Secure MongoDB/);
  }
});
