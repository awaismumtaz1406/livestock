import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import {
  errorHandler,
  notFoundHandler,
} from "./middleware/errorHandler.js";
import auth from "./routes/auth.js";
import routes from "./routes/index.js";

const app = express();

app.disable("x-powered-by");
if (process.env.VERCEL === "1") app.set("trust proxy", 1);
app.use(helmet());
// Account calls use the same-origin proxy and never enter public CORS or URL logging.
app.use("/api/v1/auth", auth);

app.use(morgan(":method :status :response-time ms"));
app.use(express.json({ limit: "100kb", inflate: false }));
app.use("/api/v1", routes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
