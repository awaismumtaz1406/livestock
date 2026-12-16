import { Router } from "express";
import { isObjectIdOrHexString } from "mongoose";
import { randomUUID } from "node:crypto";
import { fields, limit } from "../middleware/authGuard.js";
import { requireAdmin, requireUser } from "../middleware/session.js";
import User from "../models/User.js";
import AnimalListing from "../models/AnimalListing.js";
import Order from "../models/Order.js";

const router = Router();


router.get("/activity", requireUser, async (req, res) => {
  const id = req.user._id;
  const [listings, orders, incoming] = await Promise.all([
    AnimalListing.find({ sellerId: id }).select("title status price city").sort({ createdAt: -1 }).limit(50),
    Order.find({ buyerId: id }).select("listingId status amount").populate("listingId", "title")
      .sort({ createdAt: -1 }).limit(50),
    Order.find({ sellerId: id }).select("listingId status amount buyerName buyerPhone")
      .populate("listingId", "title").sort({ createdAt: -1 }).limit(50),
  ]);
  res.json({ listings, orders, incoming });
});

router.post("/apply", requireUser, limit(8), fields("farmName", "city"), async (req, res) => {
  const farmName = req.body.farmName.trim();
  const city = req.body.city.trim();
  if (!farmName || !city || farmName.length > 80 || city.length > 60) {
    return res.status(400).json({ message: "Enter a farm name and city." });
  }
  const result = await User.updateOne({
    _id: req.user._id, role: { $in: ["buyer", "seller"] },
    "sellerProfile.verificationStatus": { $ne: "verified" },
    $or: [{ "sellerProfile.applicationId": null }, { "sellerProfile.verificationStatus": "rejected" }],
  }, {
    $set: { role: "seller", sellerProfile: {
      farmName, city, verificationStatus: "pending", applicationId: randomUUID(), submittedAt: new Date(),
    } },
  });
  if (!result.modifiedCount) return res.status(409).json({ message: "Application already reviewed or pending." });
  res.status(201).json({ status: "pending" });
});

router.get("/reviews", requireAdmin, async (_req, res) => {
  const pending = await User.find({
    role: "seller", emailVerifiedAt: { $ne: null }, "sellerProfile.applicationId": { $exists: true },
    "sellerProfile.verificationStatus": "pending",
  }).select("name email sellerProfile.farmName sellerProfile.city sellerProfile.applicationId sellerProfile.submittedAt")
    .sort({ "sellerProfile.submittedAt": 1 }).limit(50);
  res.json({ pending });
});

router.post("/reviews", requireAdmin, fields("sellerId", "applicationId", "decision", "note"), async (req, res) => {
  const { sellerId, applicationId, decision, note } = req.body;
  if (!isObjectIdOrHexString(sellerId) || !applicationId || !["verified", "rejected"].includes(decision)
    || note.length > 240 || (decision === "rejected" && !note.trim())) {
    return res.status(400).json({ message: "Check the decision and give a reason for rejection." });
  }
  const reviewedAt = new Date();
  const result = await User.updateOne({
    _id: sellerId, role: "seller", emailVerifiedAt: { $ne: null },
    "sellerProfile.applicationId": applicationId, "sellerProfile.verificationStatus": "pending",
  }, {
    $set: { "sellerProfile.verificationStatus": decision, "sellerProfile.note": note.trim() },
    $push: { reviews: { applicationId, decision, note: note.trim(), reviewedAt, reviewer: req.user._id } },
  });
  if (!result.modifiedCount) return res.status(409).json({ message: "This application has changed. Refresh the queue." });
  res.json({ status: decision });
});

export default router;
