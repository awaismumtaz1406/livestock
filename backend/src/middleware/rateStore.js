import { createHash } from "node:crypto";
import { Schema, model } from "mongoose";

const Counter = model("RateCounter", new Schema({
  _id: String,
  hits: Number,
  expires: { type: Date, expires: 0 },
}));

// A fixed window shared by every Vercel instance. TTL cleanup may run late,
// so the window belongs in the key as well as in the expiry index.
export function rateStore(prefix, windowMs) {
  const bucket = key => {
    const end = (Math.floor(Date.now() / windowMs) + 1) * windowMs;
    const digest = createHash("sha256").update(key).digest("hex");
    return { id: [prefix, end, digest].join(":"), resetTime: new Date(end) };
  };
  return {
    prefix,
    async increment(key) {
      const { id, resetTime } = bucket(key);
      const row = await Counter.findOneAndUpdate({ _id: id }, {
        $inc: { hits: 1 }, $setOnInsert: { expires: resetTime },
      }, { upsert: true, returnDocument: "after" });
      return { totalHits: row.hits, resetTime };
    },
    async decrement(key) {
      await Counter.updateOne({ _id: bucket(key).id, hits: { $gt: 0 } }, { $inc: { hits: -1 } });
    },
    async resetKey(key) {
      await Counter.deleteOne({ _id: bucket(key).id });
    },
  };
}
