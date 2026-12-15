import app from "./app.js";
import { env } from "./config/env.js";

import User from "./models/User.js";
import { connectDB } from "./config/db.js";

await connectDB();
await User.init();
app.listen(env.port, "127.0.0.1", () => {
  console.log(`Backend listening on http://127.0.0.1:${env.port}`);
});
