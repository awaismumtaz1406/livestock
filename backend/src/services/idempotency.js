import { createHash } from "node:crypto";

const hash = value => createHash("sha256").update(value).digest("hex");
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  }
  return value;
}

// Both values live on the actual write. A restart cannot lose a completed request.
export const requestFields = {
  operation: { type: String, unique: true, sparse: true, select: false },
  fingerprint: { type: String, select: false },
};

export function operationFor(req) {
  const key = req.get("Idempotency-Key");
  if (key === undefined) return {};
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(key)) {
    throw Object.assign(new Error("Invalid idempotency key."), { status: 400 });
  }
  return {
    operation: hash([req.user.id, req.route.path, key].join(":")),
    fingerprint: hash(JSON.stringify(canonical(req.body ?? null))),
  };
}

export async function once(Model, metadata, perform, replay) {
  if (!metadata.operation) return perform();
  const lookup = () => Model.findOne({ operation: metadata.operation }).select("+fingerprint");
  const restore = doc => {
    if (doc.fingerprint !== metadata.fingerprint) {
      throw Object.assign(new Error("Request key was already used for different data."), { status: 409 });
    }
    return replay(doc);
  };
  const prior = await lookup();
  if (prior) return restore(prior);
  try {
    return await perform();
  } catch (error) {
    // Concurrent duplicate or a lost write acknowledgement.
    const saved = await lookup();
    if (saved) return restore(saved);
    throw error;
  }
}
