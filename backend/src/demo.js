import express from "express";
import helmet from "helmet";
import { createHash } from "node:crypto";
import { animals } from "./scripts/fixtures.js";
import { categories } from "./models/AnimalListing.js";

// Deliberately separate from application routes. Never serve sample data on connection failure.
const demo = express();
demo.use(helmet());
demo.use((_req, res, next) => {
  res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });
  next();
});
const samples = animals.map(([breed, category, , , price, city, farm, photo]) => ({
  id: createHash("sha256").update("livestock-demo:" + breed).digest("hex").slice(0, 24),
  title: breed + " " + category, category, price, city, farm, status: "available",
  images: ["/livestock.png#" + photo],
}));
const cities = [...new Set([...samples.map(item => item.city), "Islamabad"])].sort();

demo.get("/api/v1/health", (_req, res) => res.json({ status: "ok", demo: true }));
demo.get("/api/v1/health/db", (_req, res) => res.status(503).json({ connected: false, demo: true }));
demo.get(["/api/v1/auth/me", "/api/v1/auth/admin/me"], (_req, res) => res.json({ user: null, demo: true }));
demo.get("/api/v1/listings", (req, res) => {
  const { search = "", category, city, minPrice = "0", maxPrice = "9007199254740991",
    sort = "newest", ids, page = "1", limit = "24" } = req.query;
  if (Object.values(req.query).some(value => typeof value !== "string") ||
      search.length > 120 || (category && !categories.includes(category)) ||
      !["newest", "asc", "desc"].includes(sort) ||
      ![minPrice, maxPrice, page, limit].every(value => /^\d+$/.test(value) && Number.isSafeInteger(+value)) ||
      +minPrice > +maxPrice || +page < 1 || +page > 100000 || +limit < 1 || +limit > 100 ||
      (ids && (ids.length > 2500 || ids.split(",").some(id => !/^[a-f0-9]{24}$/.test(id))))) {
    return res.status(400).json({ message: "Invalid filters" });
  }
  const saved = ids === undefined ? null : new Set(ids.split(","));
  const term = search.trim().toLowerCase();
  const matches = samples.filter(item =>
    (!saved || saved.has(item.id)) && (!category || item.category === category) &&
    (!city || item.city === city) && item.price >= +minPrice && item.price <= +maxPrice &&
    [item.title, item.farm, item.city].some(value => value.toLowerCase().includes(term)));
  if (sort !== "newest") matches.sort((a, b) => (a.price - b.price) * (sort === "asc" ? 1 : -1));
  const items = matches.slice((page - 1) * limit, page * limit).map(({ farm: _farm, ...item }) => item);
  res.json({ demo: true, items, categories, cities,
    pagination: { page: +page, limit: +limit, total: matches.length, pages: Math.ceil(matches.length / limit) },
    stats: { farms: new Set(samples.map(item => item.farm)).size, breeds: samples.length,
      cities: new Set(samples.map(item => item.city)).size } });
});
demo.use((_req, res) => res.status(403).json({ code: "READ_ONLY", message: "This preview is read-only." }));
export default demo;
