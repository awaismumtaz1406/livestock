import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";

const proxy = { "/api/v1": "http://127.0.0.1:" + (process.env.AUTH_API_PORT || "3000") };
const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
const headers = Object.fromEntries(config.headers[0].headers.map(({ key, value }) => [key, value]));
export default defineConfig({
  plugins: [react()],
  base: "/",
  server: { proxy },
  preview: { proxy, headers },
});
