import express from "express";
import helmet from "helmet";
// Deliberately separate from application routes. Never serve sample data on connection failure.
const demo = express();
demo.use(helmet());
demo.use((_req, res, next) => {
  res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });
  next();
});
demo.get("/api/v1/health", (_req, res) => res.json({ status: "ok", demo: true }));
demo.get("/api/v1/health/db", (_req, res) => res.status(503).json({ connected: false, demo: true, code: "READ_ONLY" }));
demo.get(["/api/v1/auth/me", "/api/v1/auth/admin/me"], (_req, res) => res.json({ user: null, demo: true }));
demo.use((_req, res) => res.status(403).json({ code: "READ_ONLY", message: "This preview is read-only." }));
export default demo;
