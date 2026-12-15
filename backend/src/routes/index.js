import { Router } from "express";
import auth from "./auth.js";
import listings from "./listings.js";
import healthRouter from "./health.routes.js";

const router = Router();

router.use("/auth", auth);
router.use(listings);
router.use("/health", healthRouter);

export default router;
