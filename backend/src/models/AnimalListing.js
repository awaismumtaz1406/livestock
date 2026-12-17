import { requestFields } from "../services/idempotency.js";
import { Schema, model } from "mongoose";

export const categories = ["Cattle", "Goat", "Sheep", "Buffalo", "Camel"];
const text = { type: String, trim: true, required: true, maxlength: 120 };
const positive = { type: Number, min: 1, required: true };
const listingSchema = new Schema({
  ...requestFields,
  sellerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  title: text,
  breed: text,
  category: { type: String, enum: categories, required: true },
  ageMonths: positive,
  weightKg: positive,
  price: positive,
  city: text,
  vaccinationStatus: { type: String, enum: ["Vaccinated", "Unknown"], default: "Unknown" },
  status: { type: String, enum: ["available", "reserved", "sold"], default: "available" },
  images: {
    type: [{
      _id: false,
      secureUrl: { type: String, required: true, maxlength: 2048 },
      publicId: String,
      isPrimary: { type: Boolean, default: false },
    }],
    validate: (images) => images.length > 0,
  },
}, { timestamps: true });

listingSchema.index({ status: 1, category: 1, city: 1, price: 1 });
listingSchema.index({ createdAt: -1, _id: -1 });
listingSchema.index({ price: 1, _id: 1 });
listingSchema.index({ sellerId: 1, createdAt: -1, _id: -1 });
export default model("AnimalListing", listingSchema);
