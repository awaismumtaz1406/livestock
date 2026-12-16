import { Router } from "express";
import * as service from "../services/listingService.js";
import cookieParser from "cookie-parser";
import { guard, limit } from "../middleware/authGuard.js";
import { optionalUser, requireUser } from "../middleware/session.js";
const router = Router();
const signedIn = [guard, cookieParser(), requireUser, limit(60)];
router.get("/listings", guard, cookieParser(), optionalUser, async (req, res) => {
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
router.post("/listings", signedIn, async (req, res) =>
  res.status(201).json(await service.create(req.body, req.user)),
);
router.post("/orders/reserve", signedIn, async (req, res) =>
  res.status(201).json(await service.reserve(req.body, req.user)),
);
router.post("/inquiries", signedIn, async (req, res) =>
  res.status(201).json(await service.inquire(req.body, req.user)),
);
export default router;
