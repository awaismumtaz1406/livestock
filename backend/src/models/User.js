import { Schema, model } from "mongoose";

const userSchema = new Schema({
  name: { type: String, trim: true, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: String,
  passwordHash: { type: String, select: false },
  temporaryPasswordExpires: { type: Date, select: false },
  emailVerifiedAt: Date,
  verificationHash: { type: String, select: false },
  verificationCodeHash: { type: String, select: false },
  verificationAttempts: { type: Number, select: false },
  verificationExpires: { type: Date, select: false },
  verificationSentAt: { type: Date, select: false },
  adminStep: { type: Number, select: false },
  adminKeyId: { type: String, select: false },
  sessionHash: { type: String, select: false },
  sessionExpires: { type: Date, select: false },
  role: { type: String, enum: ["buyer", "seller", "admin"], default: "buyer" },
  actions: { type: [{ _id: false, operation: String, fingerprint: String }], select: false },
  reviews: { type: [{
    applicationId: String, decision: String, note: String, reviewedAt: Date,
    reviewer: { type: Schema.Types.ObjectId, ref: "User" },
  }], select: false },
  sellerProfile: {
    applicationId: String,
    submittedAt: Date,
    note: String,
    farmName: { type: String, trim: true },
    city: String,
    cnicLast4: { type: String, match: /^\d{4}$/, select: false },
    verificationStatus: {
      type: String, enum: ["pending", "verified", "rejected"], default: "pending",
    },
  },
}, { timestamps: true });

userSchema.index({ role: 1, "sellerProfile.verificationStatus": 1, "sellerProfile.submittedAt": 1 });
userSchema.index({ verificationHash: 1 }, { sparse: true, unique: true });
userSchema.index({ sessionHash: 1 }, { sparse: true, unique: true });

export default model("User", userSchema);
