import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const proxy = { "/api/v1/auth": "http://127.0.0.1:" + (process.env.AUTH_API_PORT || "3000") };
export default defineConfig({
  plugins: [react()],
  base: "/",
  server: { proxy },
  preview: { proxy },
});
