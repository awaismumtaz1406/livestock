import { Router } from "express";
import * as service from "../services/listingService.js";
import cookieParser from "cookie-parser";
import { guard, limit } from "../middleware/authGuard.js";
import { requireUser } from "../middleware/session.js";
const router = Router();
const signedIn = [guard, cookieParser(), requireUser, limit(60)];
router.get("/listings", async (req, res) =>
  res.json(await service.list(req.query)),
);
router.get("/listings/:id", async (req, res) =>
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
