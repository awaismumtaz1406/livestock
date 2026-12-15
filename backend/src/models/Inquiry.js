import { Schema, model } from "mongoose";

export default model("Inquiry", new Schema({
  listingId: { type: Schema.Types.ObjectId, ref: "AnimalListing", required: true },
  contact: { type: String, required: true },
}, { timestamps: true }));
