import { Router } from "express";
import * as service from "../services/listingService.js";
import cookieParser from "cookie-parser";
import { guard, limit } from "../middleware/authGuard.js";
import { optionalUser, requireUser } from "../middleware/session.js";
import { operationFor, once } from "../services/idempotency.js";
import AnimalListing from "../models/AnimalListing.js";
import Inquiry from "../models/Inquiry.js";
import Order from "../models/Order.js";

const router = Router();
const signedIn = [guard, cookieParser(), requireUser, limit(60, {}, "listings")];
router.get("/listings", guard, limit(600, {}, "browse"), cookieParser(), optionalUser, async (req, res) => {
  const result = await service.list(req.query);
  if (!req.user) {
    result.items = result.items.map(({ id, title, category, city, price, status, images }) =>
      ({ id, title, category, city, price, status, images: images.slice(0, 1) }));
  }
  res.json(result);
});
router.get("/listings/:id", signedIn, async (req, res) =>
  res.json(await service.find(req.params.id)),
);

const receipt = doc => ({ id: doc.id, listingId: String(doc.listingId), status: "pending" });

function write(Model, action, replay = receipt) {
  return async (req, res) => {
    const metadata = operationFor(req);
    const result = await once(Model, metadata, () => action(req.body, req.user, metadata), replay);
    res.status(201).json(result);
  };
}
router.post("/listings", signedIn, write(AnimalListing, service.create, doc => service.find(doc.id)));
router.post("/orders/reserve", signedIn, write(Order, service.reserve));
router.post("/inquiries", signedIn, (req, res) =>
  write(req.body?.type === "Reserve" ? Order : Inquiry, service.inquire)(req, res),
);
export default router;
