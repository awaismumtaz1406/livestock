import mongoose, { isObjectIdOrHexString } from "mongoose";
import AnimalListing, { categories } from "../models/AnimalListing.js";
import Inquiry from "../models/Inquiry.js";
import Order from "../models/Order.js";
import User from "../models/User.js";
import { env } from "../config/env.js";

function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

function field(value, label) {
  check(typeof value === "string" && value.trim() && value.length <= 120, "Invalid " + label);
  return value.trim();
}

function number(value, label, min = 1) {
  check(
    (typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value))) &&
      Number.isSafeInteger(Number(value)) && Number(value) >= min,
    "Invalid " + label,
  );
  return Number(value);
}

const sellerFields = "name sellerProfile.farmName sellerProfile.verificationStatus";
const verified = { role: "seller", "sellerProfile.verificationStatus": "verified" };

export function allowedPhoto(value, production = env.production, cloud = process.env.CLOUDINARY_CLOUD_NAME) {
  if (typeof value !== "string" || value.length > 2048 || !URL.canParse(value)) return false;
  const url = new URL(value);
  const match = /^\/([A-Za-z0-9_-]+)\/image\/upload\/(.+)$/.exec(url.pathname);
  return url.protocol === "https:" && url.host === "res.cloudinary.com" &&
    !url.username && !url.password && Boolean(match) &&
    (!production && !cloud || match[1] === cloud);
}

function present(item) {
  const { sellerId: seller, images } = item;
  return {
    id: item.id, title: item.title, breed: item.breed, category: item.category,
    ageMonths: item.ageMonths, weightKg: item.weightKg, price: item.price,
    city: item.city, vaccinationStatus: item.vaccinationStatus, status: item.status,
    seller: {
      name: seller?.sellerProfile.farmName || seller?.name || "Unknown farm",
      verified: seller?.sellerProfile.verificationStatus === "verified",
    },
    images: [...images].sort((a, b) => b.isPrimary - a.isPrimary).map((photo) => photo.secureUrl)
      .filter(src => /^\/livestock\.png#[0-5]$/.test(src) || allowedPhoto(src)),
  };
}

export async function list({
  search = "", category = "", city = "", minPrice = 0, maxPrice = Number.MAX_SAFE_INTEGER,
  sort = "newest", page = 1, limit = 24, ids,
}) {
  const low = number(minPrice, "minimum price", 0);
  const high = number(maxPrice, "maximum price", 0);
  page = number(page, "page");
  limit = number(limit, "limit");
  check(
    low <= high && limit <= 100 && page <= 100000 && (!category || categories.includes(category)) &&
      ["newest", "asc", "desc"].includes(sort) &&
      [search, category, city].every((s) => typeof s === "string" && s.length <= 120),
    "Invalid filters",
  );

  const filter = { price: { $gte: low, $lte: high } };
  if (ids !== undefined) {
    check(typeof ids === "string" && ids.length <= 2500, "Invalid favorites");
    const values = ids ? ids.split(",") : [];
    check(values.every(id => /^[0-9a-f]{24}$/i.test(id)), "Invalid favorite ID");
    filter._id = { $in: values };
  }
  if (category) filter.category = category;
  if (city) filter.city = city;
  if (search.trim()) {
    const pattern = new RegExp(search.trim().replace(/[.*+?^$()|[\]\\]/g, "\\$&"), "i");
    const sellers = await User.distinct("_id", { ...verified, "sellerProfile.farmName": pattern });
    filter.$or = [
      { title: pattern }, { breed: pattern }, { city: pattern }, { category: pattern },
      { sellerId: { $in: sellers } },
    ];
  }
  const order = sort === "newest" ? { createdAt: -1 } : { price: sort === "asc" ? 1 : -1 };
  const [items, total, cities, breeds, farms] = await Promise.all([
    AnimalListing.find(filter).sort({ ...order, _id: sort === "asc" ? 1 : -1 }).skip((page - 1) * limit)
      .limit(limit).populate("sellerId", sellerFields),
    AnimalListing.countDocuments(filter),
    AnimalListing.distinct("city"),
    AnimalListing.distinct("breed", { vaccinationStatus: "Vaccinated" }),
    User.countDocuments(verified),
  ]);
  return {
    items: items.map(present), categories, cities: [...new Set([...cities, "Lahore", "Karachi", "Bahawalpur", "Multan", "Faisalabad", "Islamabad"])].sort(),
    stats: { farms, breeds: breeds.length, cities: cities.length },
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

function checkId(id) {
  check(typeof id === "string" && isObjectIdOrHexString(id), "Listing not found", 404);
}

export async function find(id) {
  checkId(id);
  const item = await AnimalListing.findById(id).populate("sellerId", sellerFields);
  check(item, "Listing not found", 404);
  return present(item);
}

export async function create(data = {}, seller, metadata = {}) {
  check(seller.role === "seller" && seller.sellerProfile.verificationStatus === "verified",
    "Your farm must be approved before publishing.", 403);
  const { category, vaccinationStatus, images } = data;
  check(categories.includes(category), "Invalid category");
  check(["Vaccinated", "Unknown"].includes(vaccinationStatus), "Invalid vaccination status");
  check(Array.isArray(images) && images.length && images.length <= 20, "Provide 1–20 images");
  const photos = images.map((photo, index) => {
    const url = typeof photo === "string" ? photo : photo?.secureUrl;
    check(typeof url === "string" && url.length <= 2048 && URL.canParse(url), "Provide HTTPS image URLs");
    const parsed = new URL(url);
    check(parsed.protocol === "https:" && !parsed.username && !parsed.password, "Use HTTPS photo links without credentials.");
    check(allowedPhoto(url), "Use an image upload URL from the marketplace Cloudinary account.");
    return {
      secureUrl: parsed.href,
      publicId: photo.publicId == null ? undefined : field(photo.publicId, "public ID"),
      isPrimary: index === Math.max(0, images.findIndex((p) => p?.isPrimary === true)),
    };
  });

  const city = seller.sellerProfile.city;
  const item = new AnimalListing({
    ...metadata, sellerId: seller._id, category, city, vaccinationStatus, images: photos,
    title: field(data.title, "title"), breed: field(data.breed, "breed"),
    ageMonths: number(data.ageMonths, "age"), weightKg: number(data.weightKg, "weight"),
    price: number(data.price, "price"),
  });
  await item.save();
  item.sellerId = seller;
  return present(item);
}

function phone(data) {
  check(typeof data.listingId === "string" && data.listingId.trim(), "Missing listing ID");
  checkId(data.listingId);
  const contact = field(data.buyerPhone ?? data.contact, "phone");
  check(/^(?:\+92|0)3\d{9}$/.test(contact), "Enter a Pakistani mobile number like 03001234567");
  return contact;
}

export async function reserve(data = {}, buyer, metadata = {}) {
  if (env.production) {
    return mongoose.connection.transaction(session => placeOrder(data, buyer, metadata, session));
  }
  return placeOrder(data, buyer, metadata, null);
}

async function placeOrder(data, buyer, metadata, session) {
  const buyerPhone = phone(data);
  const buyerName = buyer.name;
  const { listingId } = data;
  const listing = await AnimalListing.findOneAndUpdate(
    { _id: listingId, status: "available", sellerId: { $ne: buyer._id } },
    { $set: { status: "reserved" } },
    { returnDocument: "after", session },
  );
  if (!listing) {
    check(await AnimalListing.exists({ _id: listingId }), "Listing not found", 404);
    check(!(await AnimalListing.exists({ _id: listingId, sellerId: buyer._id })), "You cannot reserve your own animal.", 403);
    check(false, "Animal already reserved or sold", 409);
  }
  const order = new Order({
    ...metadata, listingId, buyerId: buyer._id, sellerId: listing.sellerId, amount: listing.price, buyerName, buyerPhone,
  });
  try {
    await order.save({ session });
  } catch (error) {
    if (session) throw error;
    // Standalone MongoDB has no multi-document transactions. Check uncertain writes
    // before releasing only the hold that this request acquired.
    if (!(await Order.exists({ _id: order._id }))) {
      await AnimalListing.updateOne(
        { _id: listingId, status: "reserved", updatedAt: listing.updatedAt },
        { $set: { status: "available" } },
      );
      throw error;
    }
  }
  return { id: order.id, listingId, status: "pending" };
}

export async function inquire(data = {}, buyer, metadata = {}) {
  if (data.type === "Reserve") return reserve(data, buyer, metadata);
  check(data.type === "Inquire", "Choose a request type");
  const contact = phone(data);
  const { listingId } = data;
  const listing = await AnimalListing.findById(listingId).select("sellerId");
  check(listing, "Listing not found", 404);
  const request = await Inquiry.create({ ...metadata, listingId, contact, sellerId: listing.sellerId });
  return { id: request.id, listingId, status: "pending" };
}
