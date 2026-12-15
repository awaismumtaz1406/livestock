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

export const env = {
  mongodbUri: process.env.MONGODB_URI,
  port: parsePort(process.env.PORT),
};
