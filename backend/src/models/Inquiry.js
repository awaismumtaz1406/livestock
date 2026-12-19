import { requestFields } from "../services/idempotency.js";
import { Schema, model } from "mongoose";

const inquirySchema = new Schema({
  ...requestFields,
  listingId: { type: Schema.Types.ObjectId, ref: "AnimalListing", required: true },
  sellerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  contact: { type: String, required: true },
}, { timestamps: true });
inquirySchema.index({ sellerId: 1, createdAt: -1, _id: -1 });
export default model("Inquiry", inquirySchema);
