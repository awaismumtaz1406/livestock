import { Router } from "express";
import { getHealth } from "../controllers/health.controller.js";

import { databaseReady } from "../config/db.js";

const router = Router();

router.get("/", getHealth);

router.get("/db", (_req, res) => {
  const connected = databaseReady();
  res.status(connected ? 200 : 503).json({ status: connected ? "ok" : "unavailable", connected });
});

export default router;
