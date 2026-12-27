import { demoMode } from "../backend/src/config/env.js";
import { category, diagnostics } from "../backend/src/config/diagnostics.js";
import demo from "../backend/src/demo.js";
import app from "../backend/src/app.js";
import { initialize } from "../backend/src/config/startup.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    if (demoMode()) return demo(req, res);
    await initialize();
  } catch (error) {
    const code = category(error);
    console.error("API startup failed", code);
    res.writeHead(503, { "Content-Type": "application/json", "Retry-After": "10" });
    const health = req.url.split("?")[0] === "/api/v1/health/db";
    return res.end(JSON.stringify(health ? diagnostics(code) :
      { code, message: "Service unavailable. Try again shortly." }));
  }
  return app(req, res);
}
