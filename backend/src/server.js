import app from "./app.js";
import { env } from "./config/env.js";

import { initialize } from "./config/startup.js";

try {
  await initialize();
} catch (error) {
  // Driver error messages and nested connection options can contain credentials.
  console.error("Backend initialization failed", error.name);
  process.exit(1);
}
app.listen(env.port, "127.0.0.1", () => {
  console.log(`Backend listening on http://127.0.0.1:${env.port}`);
});
