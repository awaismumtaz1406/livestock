import { createTimestamp } from "../utils/http.js";

export const getHealth = (_req, res) => {
  res.status(200).json({
    status: "ok",
    timestamp: createTimestamp(),
  });
};
