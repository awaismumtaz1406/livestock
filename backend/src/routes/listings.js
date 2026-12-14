import { Router } from "express";
import * as service from "../services/listingService.js";
const router = Router();
router.get("/listings", async (req, res) =>
  res.json(await service.list(req.query)),
);
router.get("/listings/:id", async (req, res) =>
  res.json(await service.find(req.params.id)),
);
router.post("/listings", async (req, res) =>
  res.status(201).json(await service.create(req.body)),
);
router.post("/orders/reserve", async (req, res) =>
  res.status(201).json(await service.reserve(req.body)),
);
router.post("/inquiries", async (req, res) =>
  res.status(201).json(await service.inquire(req.body)),
);
export default router;
