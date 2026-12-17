import { requestFields } from "../services/idempotency.js";
import { Schema, model } from "mongoose";

export default model("Inquiry", new Schema({
  ...requestFields,
  listingId: { type: Schema.Types.ObjectId, ref: "AnimalListing", required: true },
  contact: { type: String, required: true },
}, { timestamps: true }));
