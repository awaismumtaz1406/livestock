import { Router } from "express";
import listings from "./listings.js";
import healthRouter from "./health.routes.js";

const router = Router();

router.use(listings);
router.use("/health", healthRouter);

export default router;
