import test from "node:test";
import assert from "node:assert/strict";
import { connectionOptions, requireApplicationRole } from "../src/config/db.js";

test("remote production connections require TLS and bounded waits", () => {
  const uri = "mongodb+srv://cluster.example.invalid/staging";
  const opts = connectionOptions(uri, true);
  assert.equal(opts.tls, true);
  assert.ok(opts.waitQueueTimeoutMS > 0 && opts.socketTimeoutMS > 0);
  for (const option of ["tls=false", "ssl=false", "tlsAllowInvalidCertificates=true", "tlsInsecure=true"]) {
    assert.throws(() => connectionOptions(uri + "?" + option, true), /Secure MongoDB/);
  }
});

test("only one readWrite grant scoped to the application database passes", () => {
  const grant = { role: "readWrite", db: "staging" };
  requireApplicationRole("staging", [grant]);
  for (const roles of [undefined, [], [{ ...grant, role: "atlasAdmin" }],
    [{ ...grant, db: "other" }], [grant, { db: "admin", role: "root" }]]) {
    assert.throws(() => requireApplicationRole("staging", roles), /readWrite/);
  }
});

test("connected production reads and writes require the configured media tenant", async () => {
  const { allowedPhoto } = await import("../src/services/listingService.js");
  const image = "https://res.cloudinary.com/shop/image/upload/sample.jpg";
  assert.ok(allowedPhoto(image, true, "shop"));
  assert.equal(allowedPhoto(image, true, ""), false);
  assert.equal(allowedPhoto(image, true, "another"), false);
  assert.equal(allowedPhoto(image.replace("upload", "fetch"), true, "shop"), false);
  assert.equal(allowedPhoto(image.replace("https:", "http:"), true, "shop"), false);
});
