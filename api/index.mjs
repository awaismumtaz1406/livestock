import demo from "../backend/src/demo.js";
import app from "../backend/src/app.js";
import { initialize } from "../backend/src/config/startup.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (process.env.READ_ONLY_DEMO === "1") return demo(req, res);
  try {
    await initialize();
  } catch (error) {
    console.error("API startup failed", error.name);
    res.writeHead(503, { "Content-Type": "application/json", "Retry-After": "10" });
    return res.end(JSON.stringify({ message: "Service unavailable. Try again shortly." }));
  }
  return app(req, res);
}
