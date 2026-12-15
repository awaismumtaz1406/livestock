import { Schema, model } from "mongoose";

const userSchema = new Schema({
  name: { type: String, trim: true, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: String,
  passwordHash: { type: String, select: false },
  role: { type: String, enum: ["buyer", "seller", "admin"], default: "buyer" },
  sellerProfile: {
    farmName: { type: String, trim: true },
    city: String,
    cnicLast4: { type: String, match: /^\d{4}$/, select: false },
    verificationStatus: {
      type: String, enum: ["pending", "verified", "rejected"], default: "pending",
    },
  },
}, { timestamps: true });

export default model("User", userSchema);
