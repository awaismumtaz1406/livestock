import app from "./app.js";
import { env } from "./config/env.js";

import { initialize } from "./config/startup.js";

await initialize();
app.listen(env.port, "127.0.0.1", () => {
  console.log(`Backend listening on http://127.0.0.1:${env.port}`);
});
