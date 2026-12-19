import { requestFields } from "../services/idempotency.js";
import { Schema, model } from "mongoose";

const orderSchema = new Schema({
  ...requestFields,
  buyerId: { type: Schema.Types.ObjectId, ref: "User" },
  sellerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  listingId: { type: Schema.Types.ObjectId, ref: "AnimalListing", required: true, index: true },
  buyerName: { type: String, trim: true },
  buyerPhone: { type: String, required: true },
  amount: { type: Number, min: 1, required: true },
  status: {
    type: String, enum: ["pending_payment", "confirmed", "cancelled", "completed"],
    default: "pending_payment",
  },
  payment: {
    provider: String,
    transactionRef: String,
    status: { type: String, default: "pending" },
    paidAt: Date,
  },
  delivery: {
    address: String,
    city: String,
    status: { type: String, enum: ["pending", "in_transit", "delivered"], default: "pending" },
    updatedAt: { type: Date, default: Date.now },
  },
}, { timestamps: true });

orderSchema.index({ buyerId: 1, createdAt: -1 });
orderSchema.index({ sellerId: 1, createdAt: -1 });
export default model("Order", orderSchema);
