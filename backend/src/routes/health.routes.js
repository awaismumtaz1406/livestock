import { Router } from "express";
import { getHealth } from "../controllers/health.controller.js";

import mongoose from "mongoose";
import { category, diagnostics } from "../config/diagnostics.js";

const router = Router();

router.get("/", getHealth);

router.get("/db", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 4000 });
    res.json({ status: "ok", connected: true });
  } catch (error) {
    res.status(503).json(diagnostics(category(error)));
  }
});

export default router;
