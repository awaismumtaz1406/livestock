import { Router } from "express";
import { isObjectIdOrHexString } from "mongoose";
import { randomUUID } from "node:crypto";
import { fields, limit } from "../middleware/authGuard.js";
import { requireAdmin, requireUser } from "../middleware/session.js";
import User from "../models/User.js";
import AnimalListing from "../models/AnimalListing.js";
import Inquiry from "../models/Inquiry.js";
import Order from "../models/Order.js";
import { operationFor } from "../services/idempotency.js";
const router = Router();

async function pageOf(query, value, limit = 10) {
  if (value !== undefined && (typeof value !== "string" || !/^[1-9]\d{0,4}$/.test(value))) {
    throw Object.assign(new Error("Invalid page"), { status: 400 });
  }
  const total = await query.model.countDocuments(query.getFilter());
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Number(value || 1), pages);
  const items = await query.skip((page - 1) * limit).limit(limit);
  return { items, pagination: { total, page, pages, limit } };
}

function actionGuard(metadata) {
  return metadata.operation ? { "actions.operation": { $ne: metadata.operation } } : {};
}

async function repeated(id, metadata) {
  return metadata.operation && User.exists({ _id: id, actions: { $elemMatch: metadata } });
}


router.get("/activity", requireUser, limit(120, {}, "activity"), async (req, res) => {
  const id = req.user._id;
  const recent = { createdAt: -1, _id: -1 };
  const [listings, orders, incoming, inquiries] = await Promise.all([
    pageOf(AnimalListing.find({ sellerId: id }).select("title status price city").sort(recent), req.query.listings),
    pageOf(Order.find({ buyerId: id }).select("listingId status amount").populate("listingId", "title")
      .sort(recent), req.query.orders),
    pageOf(Order.find({ sellerId: id }).select("listingId status amount buyerName buyerPhone")
      .populate("listingId", "title").sort(recent), req.query.incoming),
    pageOf(Inquiry.find({ sellerId: id }).select("listingId contact createdAt")
      .populate("listingId", "title").sort(recent), req.query.inquiries),
  ]);
  res.json({ inquiries: inquiries.items, listings: listings.items, orders: orders.items, incoming: incoming.items,
    pagination: { inquiries: inquiries.pagination, listings: listings.pagination, orders: orders.pagination, incoming: incoming.pagination } });
});

router.post("/apply", requireUser, limit(8, {}, "apply"), fields("farmName", "city"), async (req, res) => {
  const metadata = operationFor(req);
  const farmName = req.body.farmName.trim();
  const city = req.body.city.trim();
  if (!farmName || !city || farmName.length > 80 || city.length > 60) {
    return res.status(400).json({ message: "Enter a farm name and city." });
  }
  const result = await User.updateOne({
    ...actionGuard(metadata), _id: req.user._id, role: { $in: ["buyer", "seller"] },
    "sellerProfile.verificationStatus": { $ne: "verified" },
    $or: [{ "sellerProfile.applicationId": null }, { "sellerProfile.verificationStatus": "rejected" }],
  }, {
    ...(metadata.operation && { $push: { actions: metadata } }),
    $set: { role: "seller", sellerProfile: {
      farmName, city, verificationStatus: "pending", applicationId: randomUUID(), submittedAt: new Date(),
    } },
  });
  if (!result.modifiedCount && !await repeated(req.user._id, metadata)) return res.status(409).json({ message: "Application already reviewed or pending." });
  res.status(201).json({ status: "pending" });
});

router.get("/reviews", requireAdmin, limit(120, {}, "review-read"), async (req, res) => {
  const pending = await pageOf(User.find({
    role: "seller", emailVerifiedAt: { $ne: null }, "sellerProfile.applicationId": { $exists: true },
    "sellerProfile.verificationStatus": "pending",
  }).select("name email sellerProfile.farmName sellerProfile.city sellerProfile.applicationId sellerProfile.submittedAt")
    .sort({ "sellerProfile.submittedAt": 1, _id: 1 }), req.query.page);
  res.json({ pending: pending.items, pagination: { page: pending.pagination } });
});

router.post("/reviews", requireAdmin, limit(60, {}, "review-write"), fields("sellerId", "applicationId", "decision", "note"), async (req, res) => {
  const { sellerId, applicationId, decision, note } = req.body;
  if (!isObjectIdOrHexString(sellerId) || !applicationId || !["verified", "rejected"].includes(decision)
    || note.length > 240 || (decision === "rejected" && !note.trim())) {
    return res.status(400).json({ message: "Check the decision and give a reason for rejection." });
  }
  const metadata = operationFor(req);
  const reviewedAt = new Date();
  const result = await User.updateOne({
    ...actionGuard(metadata), _id: sellerId, role: "seller", emailVerifiedAt: { $ne: null },
    "sellerProfile.applicationId": applicationId, "sellerProfile.verificationStatus": "pending",
  }, {
    $set: { "sellerProfile.verificationStatus": decision, "sellerProfile.note": note.trim() },
    $push: { ...(metadata.operation && { actions: metadata }), reviews: { applicationId, decision, note: note.trim(), reviewedAt, reviewer: req.user._id } },
  });
  if (!result.modifiedCount && !await repeated(sellerId, metadata)) return res.status(409).json({ message: "This application has changed. Refresh the queue." });
  res.json({ status: decision });
});

export default router;
