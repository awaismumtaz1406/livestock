import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config({
  path: fileURLToPath(new URL("../../.env", import.meta.url)),
  quiet: true,
});

const parsePort = (value) => {
  const port = Number(value);
  return Number.isInteger(port) && port > 0 ? port : 3000;
};

export function demoMode(value = process.env.READ_ONLY_DEMO) {
  const flag = value?.trim().toLowerCase() || "0";
  if (["1", "true"].includes(flag)) return true;
  if (["0", "false"].includes(flag)) return false;
  throw Object.assign(new Error("Invalid demo flag"), { category: "CONFIG_DEMO" });
}

export const env = {
  webOrigin: process.env.WEB_ORIGIN?.trim().replace(/\/$/, "") || "http://localhost:5173",
  production: process.env.NODE_ENV === "production" || process.env.VERCEL === "1",
  mongodbUri: process.env.MONGODB_URI?.trim(),
  port: parsePort(process.env.PORT),
};
